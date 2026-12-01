# 1.2.2 — Direct activation

- Restore required HTTP/HTTPS host permissions and direct popup activation.
- Remove per-site permission requests; retain permission checks and existing safety fixes.

# Changelog

## 1.2.1 — Activation fix
- Move first-time permission prompts to the persistent settings page to avoid popup closure interrupting rule creation.
- Refresh settings rules and logs when storage changes.
- Surface activation errors and resume paused matching rules.

## 1.2.0 — Community Edition (experimental)
- Optional per-site permissions; remove broad tabs permission.
- Pause rules lacking permission on startup/update; resume through settings.
- Serialize rule/log writes and alarm reconciliation; coalesce overlapping checks for a rule.
- Validate backups and confirm replacement; reject embedded URL credentials.
- Retry network errors only; redact new log URLs to origins.
- Clarify HTTP response status rather than claiming session authentication.
- Preserve original styling, icons, core settings, GET/HEAD and scheduling.
- Add community documentation and dependency-free tests.

## 1.1.0
Original extension supplied by the creator.
