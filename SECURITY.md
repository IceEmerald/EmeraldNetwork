<div align="center">

<img src="assets/images/ui/favicon.webp" alt="EmeraldNetwork Logo" width="60" />

# Security Policy

</div>

## Supported Versions

Only the latest live version of EmeraldNetwork is actively maintained and receives security updates.

| Version | Supported |
|---------|-----------|
| Latest (`main` branch) | Yes |
| Older commits and forks | No |

If you are testing an older commit, please confirm the issue still reproduces on the latest `main` before reporting it.

---

## Scope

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

## Reporting a Vulnerability

If you find a security vulnerability, **please do not open a public GitHub issue, pull request, or discussion.**

Report it privately through one of these channels:

- **GitHub Private Advisory** → [Report here](https://github.com/IceEmerald/EmeraldNetwork/security/advisories/new)
- **Email** → [hello@emeraldnetwork.groups.id](mailto:hello@emeraldnetwork.groups.id)

### What to include

1. A clear description of the vulnerability and the affected page, script, or route.
2. Steps to reproduce it, including the browser and version where possible.
3. A proof of concept or minimal test case.
4. The potential impact: what an attacker could read, change, or bypass.
5. Any suggested fix, if you have one.

We will acknowledge valid reports and keep you informed of progress where practical.

---

## Response Timeline

| Stage | Timeframe |
|-------|-----------|
| Acknowledgement | Within **3 days** |
| Initial assessment | Within **7 days** |
| Fix or workaround | Best effort, depends on severity and complexity |
| Public disclosure | Coordinated after a fix is available |

---

<div align="center">

Thanks for helping keep EmeraldNetwork safe

</div>
