<div align="center">
  <img src="assets/icon128.png" alt="SessionKeeper Pro logo" width="96" />
  <h1>SessionKeeper Pro</h1>
  <p><strong>Stay logged in. Stay productive.</strong></p>
  <p>v1.2.2 — Community Edition</p>
  <p>
    <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" />
    <img src="https://img.shields.io/badge/version-1.2.2-blue" alt="Version 1.2.2" />
    <img src="https://img.shields.io/badge/Manifest-V3-blue" alt="Manifest V3" />
    <img src="https://img.shields.io/badge/status-experimental-orange" alt="Experimental" />
    <img src="https://img.shields.io/badge/runtime%20dependencies-0-green" alt="Zero runtime dependencies" />
  </p>
  <p>Created by <strong>Muhammad Saad</strong></p>
  <p><a href="#installation">Installation</a> · <a href="#features">Features</a> · <a href="#privacy-and-permissions">Privacy</a> · <a href="#contributing">Contributing</a></p>
</div>

## About

SessionKeeper Pro is a free, open-source, dependency-free Chromium Manifest V3 browser extension designed to help reduce unwanted inactivity-based session timeouts. It periodically sends background HTTP requests to selected websites without visibly refreshing the page or requiring the target tab to remain open.

It was created to reduce interruptions caused by repeated logins while working with online dashboards, web applications and other authorized websites. Compatibility depends on how each website manages authentication and inactivity.

> [!IMPORTANT]
> **Website access and experimental status:** SessionKeeper Pro requests broad HTTP/HTTPS website permissions at installation or upgrade so users can add targets directly without repeated per-site prompts. This grants technical access to all HTTP/HTTPS sites. The extension is designed to send scheduled requests to configured targets, including redirects, and may use existing browser-managed authentication cookies. It has no analytics, advertisements or developer-operated backend. This AI-assisted project is experimental and has not undergone an independent security audit. Only use it where authorized and where periodic requests are permitted. See [Privacy Policy](PRIVACY.md) and [Security Policy](SECURITY.md).

## Features

- Automatically detect the current website in the extension popup.
- Add custom HTTP/HTTPS URLs without opening them first.
- Monitor an exact page URL or the site root.
- Choose intervals of 1, 5, 10, 15, 30 or 60 minutes.
- Make authenticated background `GET` or `HEAD` requests using browser-managed cookies (`credentials: include`).
- Configure request timeouts and one automatic retry after transient failures.
- Run a manual check with **Check now**.
- Manage multiple sites: pause, resume, change intervals, test or remove rules.
- View the last check time, HTTP status and local activity history.
- Receive failure and recovery notifications.
- Export and import JSON backups.
- Automatically reschedule monitoring on browser startup and extension update.
- View the number of active rules on the toolbar badge.
- Use light or dark mode.
- No external runtime libraries, CDNs, analytics or developer server.

## Installation

### Chrome, Edge and Brave (unpacked installation)

1. Download the ZIP from the repository's **Releases** section, if available, or download the source using **Code → Download ZIP**.
2. Extract the ZIP to a permanent folder.
3. Open `chrome://extensions/` in Chrome, `edge://extensions/` in Edge or `brave://extensions/` in Brave.
4. Enable **Developer mode**.
5. Click **Load unpacked**.
6. Select the folder directly containing `manifest.json` (named `sessionkeeper-pro` in the packaged release).
7. Review any website-access warning shown by your browser and pin **SessionKeeper Pro** to the toolbar.

Developer Mode installations may not display the same permission confirmation as a store installation. Browser settings can restrict or revoke website access at any time.

## Usage

### Monitor the current tab

1. Sign in to an authorized website and open a safe, read-only page.
2. Click the SessionKeeper Pro icon and select **Current tab**.
3. Choose **Current page** or **Site root** and select an interval.
4. Click **Keep this session active**. The target is designed to be added directly to the monitored sites list.

### Monitor a custom URL

1. Open the extension popup and select **Custom URL**.
2. Paste or type a safe HTTP/HTTPS URL.
3. Choose **Exact URL** or **Site root** and select an interval.
4. Click **Add custom URL** to save the target directly.

Once the required website access is granted, the extension does not initiate per-site permission prompts or require a settings-page handoff. Browser restrictions may still prevent access.

### Manage monitored websites

Click the gear icon or **Manage all** to view rules, add URLs, pause or resume monitoring, edit intervals, test requests, remove sites, inspect activity logs and manage backups. Use **Check now** to test a target's HTTP response.

## How it works and limitations

The extension uses a Manifest V3 background service worker and browser alarms to schedule HTTP requests. It uses normal browser-managed credentials where available. It does not guarantee that a website will interpret those requests as authenticated user activity.

- HTTP 200 indicates a successful HTTP response, not proof that a user is still logged in. A login page may also return HTTP 200.
- HTTP 401 indicates that valid authentication was missing or not accepted for that request.
- Monitoring cannot override absolute session lifetimes, MFA policies, anti-CSRF designs, IP/device restrictions or requirements for active JavaScript interaction in a visible tab.
- Browser shutdown, sleep, network failures and browser scheduling restrictions can delay or prevent checks.
- Only configure safe, read-only endpoints. Never configure a URL that performs a state-changing action. Respect website policies and avoid unnecessarily frequent requests.
- Do not use this extension to circumvent mandatory authentication or security controls.

## Privacy and permissions

Rules, settings and recent activity logs are stored locally in `chrome.storage.local` in your browser profile. The extension has no telemetry or developer-controlled backend. Background requests are sent to configured targets and may follow redirects; receiving websites can observe those requests as they would other network requests.

Rules and exported backups contain full target URLs, which may include sensitive identifiers or query parameters. Keep backups private and redact sensitive information from screenshots and public bug reports.

| Permission | Purpose |
| --- | --- |
| `storage` | Save rules, settings and logs locally. |
| `activeTab` | Read the currently selected page when the user explicitly opens the popup. |
| `alarms` | Schedule periodic background checks. |
| `notifications` | Notify users after repeated failures and when a target recovers. |
| `http://*/*` and `https://*/*` | Provide broad HTTP/HTTPS website access so current-tab and custom-URL targets can be added without repeated permission requests. |

Broad host permissions provide more technical access than any single configured rule requires. Users can restrict or revoke site access in their browser's extension settings; affected targets may stop working. For further information, see [PRIVACY.md](PRIVACY.md).

## Upgrading from v1.1.0

Export a backup before upgrading. For an unpacked installation, back up the existing directory, replace its contents in the same directory and reload the extension. Existing local storage is intended to remain intact. If installing from a different directory or browser profile, import your backup instead.

Rules without granted access may be paused; restore access in browser settings and click **Resume**. Sites with cross-origin redirects may behave differently. Disable older copies of the extension to avoid duplicate requests.

## Development and testing

The extension has no runtime dependencies. With Node.js 22 or later, run the automated tests from the project directory:

```bash
npm test
```

See [TESTING.md](TESTING.md) for manual browser checks before broad distribution. Automated tests are not a substitute for live browser testing or an independent security review.

## Contributing

Developers, testers, designers and documentation contributors are welcome. Forks, bug reports, feature suggestions, security reviews and pull requests are encouraged.

1. Fork the repository.
2. Create a branch for your change.
3. Make and test your changes.
4. Open a pull request describing the change and its testing.

See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). For security vulnerabilities, follow [SECURITY.md](SECURITY.md) rather than posting sensitive details publicly.

## A message from the creator

I'm Muhammad Saad, the original creator of SessionKeeper Pro. I started this project to solve a simple but frustrating problem: websites frequently logging users out due to inactivity.

I developed the project through AI-assisted programming, practical experimentation, iterative testing and refinement. Rather than keeping it private, I decided to share it freely with the open-source community.

Everyone is welcome to inspect, use, fork, modify and redistribute the project under its license. I hope the community will improve it, identify problems and build useful new versions of its own.

## Project status and support

SessionKeeper Pro is an experimental, community-oriented project provided as-is. Ongoing maintenance, updates, issue responses and technical support are not guaranteed. Community contributions and independent forks are welcome.

If the project is useful to you, consider starring the repository, sharing it with others, reporting reproducible bugs or contributing improvements. If the repository owner enables a funding link, voluntary financial support is also welcome. No payment is required to use the extension.

## License

Released under the [MIT License](LICENSE). You may use, modify and redistribute the software, including commercially, subject to the license terms and preservation of applicable copyright and license notices. The software is provided without warranty.

If incorporating code from another project, preserve its required copyright and license notices.

Original creator: **Muhammad Saad**.

See [CHANGELOG.md](CHANGELOG.md) for version history.

---

<div align="center">
  <strong>SessionKeeper Pro — built to solve a problem, shared for the community.</strong>
</div>
