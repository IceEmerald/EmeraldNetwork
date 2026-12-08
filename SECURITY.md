<div align="center">

<img src="assets/images/favicon.webp" alt="EmeraldNetwork Logo" width="60" />

# Security Policy

</div>

## 🛡️ Supported Versions

Only the latest live version of EmeraldNetwork is actively maintained and receives security updates.

| Version | Supported |
|---------|-----------|
| Latest (`main` branch) | ✅ |
| Older commits and forks | ❌ |

If you are testing an older commit, please confirm the issue still reproduces on the latest `main` before reporting it.

---

## 🔍 Scope

This policy covers the **EmeraldNetwork** website, its browser apps, and the source code in this repository.

### In scope

- Cross-site scripting (stored, reflected, or DOM-based) in pages, apps, or shared scripts.
- Authentication and session issues in the browser client, including token handling, sign-out behaviour, and redirect validation.
- Cross-account data exposure caused by storage scoping, sync, or share-link handling.
- Sensitive data exposure in the repository, shipped assets, or client-side configuration.
- Script injection or content-security-policy bypasses that can be demonstrated in this codebase.
- Service-worker or cache behaviour that could serve unintended content or leak data.
- Account, sync, or live-collaboration API behaviour implemented in this repository.
- Vulnerabilities in how the site loads or trusts third-party scripts, fonts, or libraries.

### Out of scope

- Third-party services and platforms, including identity providers, AI providers, realtime databases, CDNs, Discord, and Minecraft.
- Hosting, DNS, TLS, and network infrastructure.
- Denial-of-service, brute-force, rate-limit, spam, or resource-exhaustion testing.
- Social engineering, phishing, physical access, or attacks requiring a compromised device, browser, or extension.
- Self-XSS that requires the victim to paste code into developer tools.
- Reports produced only by an automated scanner without a reproducible proof of concept.
- Missing hardening or best-practice headers with no demonstrated security impact.
- Bugs, content issues, or feature requests that are not security vulnerabilities.

When in doubt, report it privately and we will help decide whether it is in scope.

---

## 🔐 Security measures in place

These are the controls the project currently relies on. They are listed to help researchers understand the design, not as a guarantee that every path is covered.

- **Content Security Policy** : declared in `_headers` for hosts that support it and repeated as a `<meta>` tag in each page so the policy still applies on static hosts that ignore `_headers`.
- **Additional headers** : `X-Frame-Options`, `X-Content-Type-Options`, HSTS, `Referrer-Policy`, and a restrictive `Permissions-Policy` where the host supports them.
- **Local-first storage** : app data is written to IndexedDB first. Shared data is account-scoped, and a guest scope is used when nobody is signed in.
- **Sign-in guard** : protected app routes are checked in the browser. Signed-out visitors are redirected to the account page and returned only to a same-origin URL, and redirect targets are sanitised before use. The guard includes a mobile-device exception.
- **Limited offline cache** : the service worker caches the offline page and a small shell asset list. It does not pre-cache app HTML, app scripts, or app data.
- **No analytics or tracking scripts** are included in the site.

No client-side application can protect data from the person using that browser. Session tokens, local files, and cached data should be treated as readable by the signed-in user and by anyone with access to that browser profile.

---

## 📤 What leaves the device

This context helps assess the impact of a report:

- **App data** is stored in browser storage. Supported data and profile changes sync to the account service while signed in and online. Sheets workbooks stay local and are not synced.
- **Notes live collaboration** sends the shared note, participant names, and presence to a realtime database so collaborators can follow the session.
- **Profile setup** may contact an IP geolocation service to suggest a city, region, and country.
- **AI Chat** sends the prompt, display name, saved memories, and any attached file. **Live voice** sends audio with the same account context; optional camera video or screen sharing sends JPEG frames when enabled, and video is off by default.
- **Share links** : Notes exports place the note in a `?share=` query parameter; AI Chat share links place the conversation after `#`, which browsers do not send with the page request.

See the [Privacy Policy](privacy.html) for the user-facing description.

---

## 📢 Reporting a Vulnerability

If you find a security vulnerability, **please do not open a public GitHub issue, pull request, or discussion.**

Report it privately through one of these channels:

- **GitHub Private Advisory** → [Report here](https://github.com/IceEmerald/EmeraldNetwork/security/advisories/new)
- **Email** → [hello@emeraldnetwork.groups.id](mailto:hello@emeraldnetwork.groups.id)

### What to include

1. A clear description of the vulnerability and the affected page, script, or route.
2. Steps to reproduce it, including the browser and version where possible.
3. A proof of concept or minimal test case.
4. The potential impact : what an attacker could read, change, or bypass.
5. Any suggested fix, if you have one.

We will acknowledge valid reports and keep you informed of progress where practical.

---

## ⏱️ Response Timeline

| Stage | Timeframe |
|-------|-----------|
| Acknowledgement | Within **3 days** |
| Initial assessment | Within **7 days** |
| Fix or workaround | Best effort, depends on severity and complexity |
| Public disclosure | Coordinated after a fix is available |

---

<div align="center">

Thanks for helping keep EmeraldNetwork safe 💚

</div>
