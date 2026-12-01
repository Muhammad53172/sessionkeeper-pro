export const STORAGE_KEYS = Object.freeze({
  RULES: 'rules',
  SETTINGS: 'settings',
  LOGS: 'logs'
});

export const DEFAULT_SETTINGS = Object.freeze({
  defaultInterval: 15,
  requestMethod: 'GET',
  timeoutSeconds: 20,
  retryEnabled: true,
  retryDelaySeconds: 10,
  notifyOnFailure: true,
  notifyOnRecovery: true,
  failureThreshold: 2,
  logLimit: 100
});

export const SUPPORTED_INTERVALS = Object.freeze([1, 5, 10, 15, 30, 60]);
export const ALARM_PREFIX = 'skp:';
export const LOG_LEVELS = Object.freeze({ INFO: 'info', SUCCESS: 'success', WARNING: 'warning', ERROR: 'error' });
