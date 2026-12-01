import { DEFAULT_SETTINGS } from './lib/constants.js';
import { getRules, getSettings, mutateRules } from './lib/storage.js';
import { normalizeHttpUrl, normalizeUserUrl, originLabel, toSiteRoot } from './lib/url.js';

import { hasSite } from './lib/permissions.js';

const $ = (id) => document.getElementById(id);
let currentUrl = null;
let currentRule = null;
let defaultInterval = DEFAULT_SETTINGS.defaultInterval;

boot().catch((error) => showToast(error.message || String(error)));

async function boot() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentUrl = normalizeHttpUrl(tab?.url || '');

  $('openOptions').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('manageBtn').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('currentModeBtn').addEventListener('click', () => setMode('current'));
  $('customModeBtn').addEventListener('click', () => setMode('custom'));
  $('addCustomBtn').addEventListener('click', () => addCustomUrl().catch(error => showToast(error.message || String(error))));
  $('customUrlInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') addCustomUrl().catch(error => showToast(error.message || String(error)));
  });

  const [rules, settings] = await Promise.all([getRules(), getSettings()]);
  defaultInterval = settings.defaultInterval || DEFAULT_SETTINGS.defaultInterval;
  $('intervalSelect').value = String(defaultInterval);
  $('customIntervalSelect').value = String(defaultInterval);
  updateCount(rules);

  if (!currentUrl) {
    $('unsupported').classList.remove('hidden');
    $('currentModeBtn').disabled = true;
    setMode('custom');
    return;
  }

  $('mainPanel').classList.remove('hidden');
  $('siteHost').textContent = originLabel(currentUrl);
  $('siteUrl').textContent = currentUrl;
  $('siteUrl').title = currentUrl;

  currentRule = findMatchingRule(rules, currentUrl);
  renderRule();

  $('activateBtn').addEventListener('click', () => activateCurrent().catch(error => showToast(error.message || String(error))));
  $('deactivateBtn').addEventListener('click', deactivateCurrent);
  $('pingNowBtn').addEventListener('click', pingNow);
}

function setMode(mode) {
  const custom = mode === 'custom';
  $('currentModeBtn').classList.toggle('active', !custom);
  $('customModeBtn').classList.toggle('active', custom);
  $('customPanel').classList.toggle('hidden', !custom);
  if (currentUrl) $('mainPanel').classList.toggle('hidden', custom);
  $('unsupported').classList.toggle('hidden', Boolean(currentUrl) || custom);
  if (custom) setTimeout(() => $('customUrlInput').focus(), 0);
}

function findMatchingRule(rules, url) {
  const origin = new URL(url).origin;
  return rules.find((rule) => {
    try {
      if (rule.scope === 'root') return new URL(rule.url).origin === origin;
      return normalizeHttpUrl(rule.url) === url;
    } catch {
      return false;
    }
  }) || null;
}

function renderRule() {
  const active = Boolean(currentRule && currentRule.enabled !== false);
  $('inactiveControls').classList.toggle('hidden', active);
  $('activeControls').classList.toggle('hidden', !active);
  $('statusPill').textContent = active ? 'Active' : 'Inactive';
  $('statusPill').className = `pill ${active ? 'on' : 'off'}`;
  if (!active) return;

  $('activeTarget').textContent = currentRule.scope === 'root' ? 'Site root' : 'Current page';
  $('activeInterval').textContent = `${currentRule.interval} min`;
  $('lastCheck').textContent = currentRule.lastPingAt ? formatTime(currentRule.lastPingAt) : 'Not yet';
  $('lastResult').textContent = currentRule.lastPingAt
    ? (currentRule.lastOk ? `HTTP OK${currentRule.lastStatus ? ` · ${currentRule.lastStatus}` : ''}` : `Failed${currentRule.lastStatus ? ` · ${currentRule.lastStatus}` : ''}`)
    : 'Waiting';
}

async function activateCurrent() {
  const scope = $('scopeSelect').value;
  const targetUrl = scope === 'root' ? toSiteRoot(currentUrl) : currentUrl;
  const interval = Number($('intervalSelect').value);
  if (!await hasSite(targetUrl)) throw new Error('Allow website access in your browser extension settings, then try again.');
  const rules = await getRules();
  const duplicate = findDuplicate(rules, targetUrl, scope);
  if (duplicate) {
    if (duplicate.enabled === false) {
      const next = await mutateRules(items => items.map(r => r.id === duplicate.id ? { ...r, enabled: true } : r));
      currentRule = next.find(r => r.id === duplicate.id);
      await chrome.runtime.sendMessage({ type: 'SYNC_ALARMS' });
      updateCount(next); renderRule(); showToast('Session resumed.');
    } else { showToast('That target is already being monitored.'); }
    return;
  }

  currentRule = makeRule(targetUrl, scope, interval);
  const next = await mutateRules(items => findDuplicate(items, targetUrl, scope) ? items : [...items, currentRule]);
  currentRule = findDuplicate(next, targetUrl, scope);
  await chrome.runtime.sendMessage({ type: 'SYNC_ALARMS' });
  updateCount(next);
  renderRule();
  showToast('Session keeper activated.');
}

async function addCustomUrl() {
  const input = $('customUrlInput');
  const parsed = normalizeUserUrl(input.value);
  if (!parsed) {
    input.focus();
    showToast('Enter a valid HTTP or HTTPS URL.');
    return;
  }

  const scope = $('customScopeSelect').value;
  const targetUrl = scope === 'root' ? toSiteRoot(parsed) : parsed;
  const interval = Number($('customIntervalSelect').value);
  if (!await hasSite(targetUrl)) throw new Error('Allow website access in your browser extension settings, then try again.');
  const rules = await getRules();
  const duplicate = findDuplicate(rules, targetUrl, scope);

  if (duplicate) {
    $('customStatusPill').textContent = duplicate.enabled === false ? 'Paused' : 'Exists';
    $('customStatusPill').className = `pill ${duplicate.enabled === false ? 'off' : 'on'}`;
    showToast('That URL is already in your monitored sites.');
    return;
  }

  const rule = makeRule(targetUrl, scope, interval);
  const next = await mutateRules(items => findDuplicate(items, targetUrl, scope) ? items : [...items, rule]);
  await chrome.runtime.sendMessage({ type: 'SYNC_ALARMS' });
  updateCount(next);
  input.value = '';
  $('customStatusPill').textContent = 'Added';
  $('customStatusPill').className = 'pill on';
  showToast('Custom URL added and activated.');
  setTimeout(() => {
    $('customStatusPill').textContent = 'New';
    $('customStatusPill').className = 'pill off';
  }, 1800);
}

function makeRule(targetUrl, scope, interval) {
  return {
    id: crypto.randomUUID(),
    label: originLabel(targetUrl),
    url: targetUrl,
    scope,
    interval,
    enabled: true,
    createdAt: new Date().toISOString(),
    lastPingAt: null,
    lastStatus: null,
    lastOk: null,
    consecutiveFailures: 0
  };
}

function findDuplicate(rules, targetUrl, scope) {
  return rules.find((rule) => {
    if (scope === 'root' || rule.scope === 'root') {
      try {
        return rule.scope === scope && new URL(rule.url).origin === new URL(targetUrl).origin;
      } catch {
        return false;
      }
    }
    return normalizeHttpUrl(rule.url) === normalizeHttpUrl(targetUrl);
  }) || null;
}

async function deactivateCurrent() {
  if (!currentRule) return;
  const next = await mutateRules(items => items.filter(r => r.id !== currentRule.id));
  await chrome.runtime.sendMessage({ type: 'SYNC_ALARMS' });
  currentRule = null;
  updateCount(next);
  renderRule();
  showToast('Session keeper stopped.');
}

async function pingNow() {
  if (!currentRule) return;
  const btn = $('pingNowBtn');
  const previous = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Checking…';
  try {
    const response = await chrome.runtime.sendMessage({ type: 'PING_RULE', ruleId: currentRule.id });
    if (!response?.ok) throw new Error(response?.error || 'Check failed');
    currentRule = (await getRules()).find((r) => r.id === currentRule.id) || currentRule;
    renderRule();
    showToast(response.result?.ok ? 'Check succeeded.' : 'Check failed. See Manage all for details.');
  } finally {
    btn.disabled = false;
    btn.textContent = previous;
  }
}

function updateCount(rules) {
  $('activeCount').textContent = String(rules.filter((r) => r.enabled !== false).length);
}

function formatTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function showToast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => el.classList.add('hidden'), 2600);
}
