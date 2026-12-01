import { ALARM_PREFIX, DEFAULT_SETTINGS, LOG_LEVELS } from './lib/constants.js';
import { appendLog, getRules, getSettings, initializeStorage, mutateRules } from './lib/storage.js';
import { originLabel, normalizeHttpUrl } from './lib/url.js';
import { hasSite } from './lib/permissions.js';

chrome.runtime.onInstalled.addListener(async () => {
  await initializeStorage();
  await pauseUnpermittedRules();
  await syncAlarms();
  await updateBadge();
});

chrome.runtime.onStartup.addListener(async () => {
  await initializeStorage();
  await pauseUnpermittedRules();
  await syncAlarms();
  await updateBadge();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith(ALARM_PREFIX)) return;
  const ruleId = alarm.name.slice(ALARM_PREFIX.length);
  await pingRule(ruleId, { manual: false });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error) => sendResponse({ ok: false, error: error?.message || String(error) }));
  return true;
});

async function handleMessage(message) {
  switch (message?.type) {
    case 'SYNC_ALARMS':
      await syncAlarms();
      await updateBadge();
      return {};
    case 'PING_RULE':
      return { result: await pingRule(message.ruleId, { manual: true }) };
    default:
      return {};
  }
}

async function pauseUnpermittedRules() {
  const rules = await getRules();
  const missing = new Set();
  for (const rule of rules) {
    try { if (!await hasSite(rule.url)) missing.add(rule.id); } catch { missing.add(rule.id); }
  }
  await mutateRules(items => items.map(r => missing.has(r.id) ? { ...r, enabled: false } : r));
}
chrome.permissions.onRemoved.addListener(async () => {
  await pauseUnpermittedRules(); await syncAlarms(); await updateBadge();
});
function syncAlarms() { return navigator.locks.request('skp-alarms', reconcileAlarms); }
async function reconcileAlarms() {
  const rules = await getRules();
  const alarms = await chrome.alarms.getAll();
  const desired = new Set(rules.filter((r) => r.enabled !== false).map((r) => `${ALARM_PREFIX}${r.id}`));

  for (const alarm of alarms) {
    if (alarm.name.startsWith(ALARM_PREFIX) && !desired.has(alarm.name)) {
      await chrome.alarms.clear(alarm.name);
    }
  }

  for (const rule of rules) {
    const name = `${ALARM_PREFIX}${rule.id}`;
    if (rule.enabled === false) {
      await chrome.alarms.clear(name);
      continue;
    }
    const interval = Math.max(1, Number(rule.interval) || DEFAULT_SETTINGS.defaultInterval);
    const existing = await chrome.alarms.get(name);
    if (!existing || existing.periodInMinutes !== interval) {
      await chrome.alarms.clear(name);
      await chrome.alarms.create(name, { delayInMinutes: interval, periodInMinutes: interval });
    }
  }
}

const inFlight = new Map();
function pingRule(ruleId, options) {
  if (inFlight.has(ruleId)) return inFlight.get(ruleId);
  const promise = runRule(ruleId, options).finally(() => inFlight.delete(ruleId));
  inFlight.set(ruleId, promise);
  return promise;
}
async function runRule(ruleId, { manual }) {
  const [rules, settings] = await Promise.all([getRules(), getSettings()]);
  const index = rules.findIndex((r) => r.id === ruleId);
  if (index < 0) throw new Error('Rule not found');

  const rule = rules[index];
  if (rule.enabled === false && !manual) return { skipped: true };

  const previousFailures = Number(rule.consecutiveFailures || 0);
  const startedAt = Date.now();
  let result = await executeFetch(rule.url, settings.requestMethod, settings.timeoutSeconds);

  if (result.retryable && settings.retryEnabled) {
    await delay(Math.max(1, settings.retryDelaySeconds) * 1000);
    result = await executeFetch(rule.url, settings.requestMethod, settings.timeoutSeconds);
    result.retried = true;
  }

  const now = new Date().toISOString();
  rule.lastPingAt = now;
  rule.lastStatus = result.status ?? null;
  rule.lastOk = result.ok;
  rule.lastDurationMs = Date.now() - startedAt;
  rule.lastError = result.error || null;
  rule.consecutiveFailures = result.ok ? 0 : previousFailures + 1;
  let committed = false;
  await mutateRules(items => items.map(current => {
    if (current.id !== rule.id || current.url !== rule.url || current.createdAt !== rule.createdAt) return current;
    committed = true;
    return { ...current, lastPingAt: rule.lastPingAt, lastStatus: rule.lastStatus, lastOk: rule.lastOk,
      lastDurationMs: rule.lastDurationMs, lastError: rule.lastError, consecutiveFailures: rule.consecutiveFailures };
  }));
  if (!committed) return result;

  const settingsNow = await getSettings();
  await appendLog({
    id: crypto.randomUUID(),
    ruleId: rule.id,
    label: rule.label || originLabel(rule.url),
    url: new URL(rule.url).origin,
    at: now,
    ok: result.ok,
    status: result.status ?? null,
    error: result.error || null,
    retried: Boolean(result.retried),
    durationMs: rule.lastDurationMs,
    level: result.ok ? LOG_LEVELS.SUCCESS : LOG_LEVELS.ERROR
  }, settingsNow.logLimit);

  if (!result.ok && settings.notifyOnFailure && rule.consecutiveFailures === settings.failureThreshold) {
    await safeNotify(
      `Session check failing: ${rule.label || originLabel(rule.url)}`,
      `Failed ${rule.consecutiveFailures} times in a row${result.status ? ` (HTTP ${result.status})` : ''}.`
    );
  }

  if (result.ok && previousFailures >= settings.failureThreshold && settings.notifyOnRecovery) {
    await safeNotify(
      `Session check recovered: ${rule.label || originLabel(rule.url)}`,
      `Background requests are succeeding again${result.status ? ` (HTTP ${result.status})` : ''}.`
    );
  }

  return result;
}

async function executeFetch(url, method, timeoutSeconds) {
  if (!normalizeHttpUrl(url) || !await hasSite(url)) return { ok: false, status: null, error: 'Website permission required' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(5, Number(timeoutSeconds) || 20) * 1000);
  try {
    const response = await fetch(url, {
      method: method === 'HEAD' ? 'HEAD' : 'GET',
      credentials: 'include',
      cache: 'no-store',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'Cache-Control': 'no-cache' }
    });
    return { ok: response.ok, status: response.status };
  } catch (error) {
    const message = error?.name === 'AbortError' ? 'Request timed out' : 'Network request failed';
    return { ok: false, status: null, error: message, retryable: true };
  } finally {
    clearTimeout(timer);
  }
}

async function safeNotify(title, message) {
  try {
    await chrome.notifications.create({
      type: 'basic',
      iconUrl: 'assets/icon128.png',
      title,
      message
    });
  } catch {
    // Notifications are helpful but never required for core operation.
  }
}

async function updateBadge() {
  const rules = await getRules();
  const count = rules.filter((r) => r.enabled !== false).length;
  await chrome.action.setBadgeText({ text: count ? String(count) : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#2563eb' });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
