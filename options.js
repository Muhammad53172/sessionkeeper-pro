import { DEFAULT_SETTINGS, SUPPORTED_INTERVALS } from './lib/constants.js';
import { clearLogs, getLogs, getRules, getSettings, saveRules, saveSettings, mutateRules } from './lib/storage.js';
import { normalizeHttpUrl, normalizeUserUrl, originLabel, toSiteRoot } from './lib/url.js';

import { hasSite } from './lib/permissions.js';
import { validateBackup } from './lib/backup.js';

const $ = (id) => document.getElementById(id);

boot().catch((error) => alert(error.message || String(error)));

async function boot() {
  await Promise.all([renderRules(), loadSettings(), renderLogs()]);
  const pending = new URLSearchParams(location.hash.slice(1));
  const target = normalizeHttpUrl(pending.get('url'));
  if (target) {
    $('newRuleUrl').value = target;
    $('newRuleScope').value = pending.get('scope') === 'root' ? 'root' : 'page';
    if (SUPPORTED_INTERVALS.includes(Number(pending.get('interval')))) $('newRuleInterval').value = pending.get('interval');
    $('addRuleStatus').textContent = 'Click Add URL to activate this target.';
    $('addRuleBtn').focus();
    history.replaceState(null, '', location.pathname);
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.rules) renderRules().catch(console.error);
    if (changes.logs) renderLogs().catch(console.error);
  });
  $('saveSettings').addEventListener('click', persistSettings);
  $('addRuleBtn').addEventListener('click', () => addCustomRule().catch(showAddError));
  $('newRuleUrl').addEventListener('keydown', (event) => { if (event.key === 'Enter') addCustomRule().catch(showAddError); });
  $('clearLogs').addEventListener('click', async () => { await clearLogs(); await renderLogs(); });
  $('exportBtn').addEventListener('click', exportBackup);
  $('importInput').addEventListener('change', importBackup);
}

function showAddError(error) {
  $('addRuleStatus').textContent = error.message || String(error);
  $('addRuleStatus').style.color = 'var(--danger)';
}

async function addCustomRule() {
  const status = $('addRuleStatus');
  status.textContent = '';
  const parsed = normalizeUserUrl($('newRuleUrl').value);
  if (!parsed) {
    status.textContent = 'Enter a valid HTTP or HTTPS URL.';
    status.style.color = 'var(--danger)';
    $('newRuleUrl').focus();
    return;
  }

  const scope = $('newRuleScope').value;
  const targetUrl = scope === 'root' ? toSiteRoot(parsed) : parsed;
  const interval = Number($('newRuleInterval').value);
  if (!await hasSite(targetUrl)) throw new Error('Allow website access in your browser extension settings, then try again.');
  const duplicateOf = (rule) => {
    try {
      if (scope === 'root' || rule.scope === 'root') {
        return rule.scope === scope && new URL(rule.url).origin === new URL(targetUrl).origin;
      }
      return normalizeHttpUrl(rule.url) === normalizeHttpUrl(targetUrl);
    } catch { return false; }
  };

  const existing = (await getRules()).find(duplicateOf);
  if (existing && existing.enabled === false) {
    await mutateRules(items => items.map(r => r.id === existing.id ? { ...r, enabled: true, interval } : r));
    await chrome.runtime.sendMessage({ type: 'SYNC_ALARMS' });
    status.textContent = 'Session resumed.';
    $('newRuleUrl').value = '';
    await renderRules();
    return;
  }
  if (existing) {
    status.textContent = 'That target already exists.';
    status.style.color = 'var(--danger)';
    return;
  }

  const newRule = {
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

  await mutateRules(items => items.some(duplicateOf) ? items : [...items, newRule]);
  await chrome.runtime.sendMessage({ type: 'SYNC_ALARMS' });
  $('newRuleUrl').value = '';
  status.textContent = 'Custom URL added and activated.';
  status.style.color = 'var(--ok)';
  await renderRules();
}

async function renderRules() {
  const rules = await getRules();
  $('rulesCount').textContent = String(rules.length);
  $('rulesEmpty').style.display = rules.length ? 'none' : 'block';
  const host = $('rulesList');
  host.textContent = '';

  for (const rule of rules) {
    const row = document.createElement('div');
    row.className = 'rule';

    const main = document.createElement('div');
    main.className = 'rule-main';
    const name = document.createElement('strong');
    name.textContent = rule.label || originLabel(rule.url);
    const url = document.createElement('small');
    url.textContent = rule.url;
    url.title = rule.url;
    main.append(name, url);

    const interval = document.createElement('select');
    for (const value of SUPPORTED_INTERVALS) {
      const option = document.createElement('option');
      option.value = String(value);
      option.textContent = `${value} min`;
      if (Number(rule.interval) === value) option.selected = true;
      interval.appendChild(option);
    }
    interval.addEventListener('change', async () => {
      await mutateRule(rule.id, (r) => ({ ...r, interval: Number(interval.value) }));
      await chrome.runtime.sendMessage({ type: 'SYNC_ALARMS' });
    });

    const status = document.createElement('div');
    status.className = `rule-status ${rule.lastPingAt ? (rule.lastOk ? 'ok' : 'bad') : 'wait'}`;
    status.textContent = rule.enabled === false ? 'Paused' : rule.lastPingAt ? (rule.lastOk ? `HTTP OK${rule.lastStatus ? ` · ${rule.lastStatus}` : ''}` : `Failed${rule.lastStatus ? ` · ${rule.lastStatus}` : ''}`) : 'Waiting';

    const actions = document.createElement('div');
    actions.className = 'rule-actions';
    const toggle = button(rule.enabled === false ? 'Resume' : 'Pause', 'secondary', async () => {
      if (rule.enabled === false && !await hasSite(rule.url)) { alert('Allow website access in your browser extension settings.'); return; }
      await mutateRule(rule.id, (r) => ({ ...r, enabled: r.enabled === false }));
      await chrome.runtime.sendMessage({ type: 'SYNC_ALARMS' });
      await renderRules();
    });
    const test = button('Test', 'secondary', async (btn) => {
      if (!await hasSite(rule.url)) { alert('Allow website access in your browser extension settings.'); return; }
      const old = btn.textContent; btn.disabled = true; btn.textContent = 'Testing…';
      try { await chrome.runtime.sendMessage({ type: 'PING_RULE', ruleId: rule.id }); await Promise.all([renderRules(), renderLogs()]); }
      finally { btn.disabled = false; btn.textContent = old; }
    });
    const remove = button('Remove', 'danger-soft', async () => {
      await mutateRules(items => items.filter(r => r.id !== rule.id));
      await chrome.runtime.sendMessage({ type: 'SYNC_ALARMS' });
      await renderRules();
    });
    actions.append(toggle, test, remove);

    row.append(main, interval, status, actions);
    host.appendChild(row);
  }
}

async function mutateRule(id, updater) {
  await mutateRules(items => items.map(r => r.id === id ? updater(r) : r));
}

async function loadSettings() {
  const settings = await getSettings();
  $('defaultInterval').value = String(settings.defaultInterval);
  $('requestMethod').value = settings.requestMethod;
  $('timeoutSeconds').value = String(settings.timeoutSeconds);
  $('failureThreshold').value = String(settings.failureThreshold);
  $('logLimit').value = String(settings.logLimit);
  $('newRuleInterval').value = String(settings.defaultInterval || DEFAULT_SETTINGS.defaultInterval);
  $('retryEnabled').checked = Boolean(settings.retryEnabled);
  $('notifyOnFailure').checked = Boolean(settings.notifyOnFailure);
  $('notifyOnRecovery').checked = Boolean(settings.notifyOnRecovery);
}

async function persistSettings() {
  const settings = {
    ...DEFAULT_SETTINGS,
    defaultInterval: Number($('defaultInterval').value),
    requestMethod: $('requestMethod').value,
    timeoutSeconds: Number($('timeoutSeconds').value),
    failureThreshold: Number($('failureThreshold').value),
    logLimit: Number($('logLimit').value),
    retryEnabled: $('retryEnabled').checked,
    notifyOnFailure: $('notifyOnFailure').checked,
    notifyOnRecovery: $('notifyOnRecovery').checked
  };
  await saveSettings(settings);
  $('saveStatus').textContent = 'Saved';
  setTimeout(() => $('saveStatus').textContent = '', 1800);
}

async function renderLogs() {
  const logs = await getLogs();
  $('logsEmpty').style.display = logs.length ? 'none' : 'block';
  const host = $('logsList');
  host.textContent = '';
  for (const log of logs) {
    const row = document.createElement('div'); row.className = 'log';
    const when = document.createElement('div'); when.className = 'muted'; when.textContent = formatDate(log.at);
    const label = document.createElement('div'); label.textContent = log.label || originLabel(log.url); label.title = log.url;
    const result = document.createElement('div'); result.className = log.ok ? 'ok' : 'bad'; result.textContent = log.ok ? `HTTP OK${log.status ? ` · ${log.status}` : ''}` : `Failed${log.status ? ` · ${log.status}` : ''}`;
    const duration = document.createElement('div'); duration.className = 'muted'; duration.textContent = `${log.durationMs ?? '—'} ms${log.retried ? ' · retry' : ''}`;
    row.append(when, label, result, duration); host.appendChild(row);
  }
}

async function exportBackup() {
  const [rules, settings] = await Promise.all([getRules(), getSettings()]);
  const payload = { format: 'sessionkeeper-pro-backup', version: 1, exportedAt: new Date().toISOString(), rules, settings };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `sessionkeeper-pro-backup-${new Date().toISOString().slice(0,10)}.json`; a.click();
  URL.revokeObjectURL(url);
}

async function importBackup(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('Backup is too large.');
    const data = JSON.parse(await file.text());
    const clean = validateBackup(data);
    if (!confirm('Replace your existing rules and settings with this backup? Rules without website permission will be paused.')) return;
    for (const rule of clean.rules) if (!await hasSite(rule.url)) rule.enabled = false;
    await saveRules(clean.rules);
    await saveSettings(clean.settings);
    await chrome.runtime.sendMessage({ type: 'SYNC_ALARMS' });
    await Promise.all([renderRules(), loadSettings()]);
  } catch (error) {
    alert(error.message || String(error));
  } finally {
    event.target.value = '';
  }
}

function button(text, style, handler) {
  const btn = document.createElement('button'); btn.className = `btn ${style}`; btn.textContent = text; btn.addEventListener('click', () => handler(btn)); return btn;
}
function formatDate(iso) { const d = new Date(iso); return Number.isNaN(d.getTime()) ? 'Unknown' : d.toLocaleString(); }
