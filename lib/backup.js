import { DEFAULT_SETTINGS, SUPPORTED_INTERVALS } from './constants.js';
import { normalizeHttpUrl, toSiteRoot, originLabel } from './url.js';
const fail = () => { throw new Error('Invalid SessionKeeper Pro backup.'); };
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export function validateBackup(data) {
  if (!object(data) || data.format !== 'sessionkeeper-pro-backup' || data.version !== 1 || !Array.isArray(data.rules) || data.rules.length > 500 || !object(data.settings)) fail();
  const ids = new Set(), targets = new Set();
  const rules = data.rules.map(r => {
    if (!object(r) || typeof r.url !== 'string' || r.url.length > 8192 || !['root','page'].includes(r.scope) || !SUPPORTED_INTERVALS.includes(r.interval) || typeof r.enabled !== 'boolean') fail();
    const parsed = normalizeHttpUrl(r.url);
    if (!parsed) fail();
    const url = r.scope === 'root' ? toSiteRoot(parsed) : parsed;
    const key = `${r.scope}:${url}`;
    if (targets.has(key)) fail();
    targets.add(key);
    if (typeof r.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(r.id) || ids.has(r.id)) fail();
    ids.add(r.id);
    return { id: r.id, url, scope: r.scope, interval: r.interval, enabled: r.enabled, label: originLabel(url), createdAt: new Date().toISOString(), lastPingAt: null, lastStatus: null, lastOk: null, consecutiveFailures: 0 };
  });
  const settings = {...DEFAULT_SETTINGS};
  const allowed = { defaultInterval: SUPPORTED_INTERVALS, requestMethod: ['GET','HEAD'], timeoutSeconds: [10,20,30], failureThreshold: [1,2,3], logLimit: [50,100,250], retryDelaySeconds: [10] };
  for (const [key, values] of Object.entries(allowed)) {
    if (Object.hasOwn(data.settings,key)) { if (!values.includes(data.settings[key])) fail(); settings[key] = data.settings[key]; }
  }
  for (const key of ['retryEnabled','notifyOnFailure','notifyOnRecovery']) {
    if (Object.hasOwn(data.settings,key)) { if (typeof data.settings[key] !== 'boolean') fail(); settings[key] = data.settings[key]; }
  }
  return {rules, settings};
}
