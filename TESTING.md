# Testing before public installation

Automated: `npm test` (URL, permission patterns, backup validation, mocked concurrent storage writes). Syntax check: `node --check` on JavaScript files. Automated tests do not verify actual browser cookies or authentication.

Manual regression checklist in a separate Chromium profile:
- Load unpacked; inspect extension/service worker errors.
- Add an authorized read-only URL from current tab and custom URL; verify direct addition without per-site prompts after granting install-time access.
- Test now, verify HTTP result and log; verify GET and HEAD separately.
- Set two rules to one minute and confirm both log entries survive; edit, pause and remove rules during a request.
- Verify notification settings, restart, badge count, dark mode and backup export/import.
- Upgrade a test 1.1.0 installation after backing up; restore access in browser settings if needed and resume paused rules.
- Verify actual session retention on an authorized test site, including redirects, logout, sleep/wake and network failures. A 200 response is insufficient evidence.
- Revoke permission and confirm checks stop.

Browser testing of 1.2.2 remains required.
