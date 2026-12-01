import { DEFAULT_SETTINGS, STORAGE_KEYS } from './constants.js';

export async function getRules() {
  const result = await chrome.storage.local.get({ [STORAGE_KEYS.RULES]: [] });
  return Array.isArray(result[STORAGE_KEYS.RULES]) ? result[STORAGE_KEYS.RULES] : [];
}

export async function mutateRules(update) {
  return navigator.locks.request('skp-rules', async () => {
    const rules = await getRules();
    const next = update(rules);
    await chrome.storage.local.set({ [STORAGE_KEYS.RULES]: next });
    return next;
  });
}
export async function saveRules(rules) { return mutateRules(() => rules); }

export async function getSettings() {
  const result = await chrome.storage.local.get({ [STORAGE_KEYS.SETTINGS]: DEFAULT_SETTINGS });
  return { ...DEFAULT_SETTINGS, ...(result[STORAGE_KEYS.SETTINGS] || {}) };
}

export async function saveSettings(settings) {
  const clean = { ...DEFAULT_SETTINGS, ...settings };
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: clean });
  return clean;
}

export async function getLogs() {
  const result = await chrome.storage.local.get({ [STORAGE_KEYS.LOGS]: [] });
  return Array.isArray(result[STORAGE_KEYS.LOGS]) ? result[STORAGE_KEYS.LOGS] : [];
}

export async function appendLog(entry, limit) {
  await navigator.locks.request('skp-logs', async () => {
    const logs = await getLogs();
    logs.unshift(entry);
    await chrome.storage.local.set({ [STORAGE_KEYS.LOGS]: logs.slice(0, limit) });
  });
}

export async function clearLogs() {
  await navigator.locks.request('skp-logs', () => chrome.storage.local.set({ [STORAGE_KEYS.LOGS]: [] }));
}

export async function initializeStorage() {
  // Reads supply defaults; avoid overwriting data during startup.
  await getSettings();
}
