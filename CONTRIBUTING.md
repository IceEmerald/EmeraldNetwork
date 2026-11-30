<div align="center">

<img src="assets/images/favicon.webp" alt="EmeraldNetwork Logo" width="60" />

# Contributing to EmeraldNetwork

</div>

Thanks for your interest in contributing! EmeraldNetwork is a **static, no-build-step website** with browser-based apps, maintained by [IceEmerald](https://github.com/IceEmerald). This guide explains how to report problems, suggest changes, and get a pull request merged.

By participating in this project, you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md). Contributions are accepted under the project's [license](LICENSE).

---

## 🐛 Reporting bugs

- Search [existing issues](https://github.com/IceEmerald/EmeraldNetwork/issues) first to avoid duplicates.
- Open a new issue with:
  1. A clear title and description.
  2. Steps to reproduce.
  3. Expected vs. actual behaviour.
  4. The page/app and route involved (e.g. `notes.html`, `/docs`).
  5. Browser and version, OS, and any console errors.
  6. Screenshots or recordings where helpful; a minimal reproduction is a plus.
- Only the latest `main` is supported; confirm the issue still reproduces there.

**Security vulnerabilities are different:** please do **not** open a public issue, pull request, or discussion. Follow [SECURITY.md](SECURITY.md) to report privately.

---

## 💡 Suggesting features

- Check existing issues first.
- Explain the problem, the proposed behaviour, and who it helps; note any alternatives you considered.
- Keep scope small and flag anything that would require a build step, a framework, new third-party scripts/fonts, new network calls, storage changes, or Content-Security-Policy changes.

---

## 🚀 Getting started

No build step, no framework, no bundler. Clone the repository and serve the root folder with any static web server:

```sh
git clone https://github.com/IceEmerald/EmeraldNetwork.git
cd EmeraldNetwork
python3 -m http.server 8000   # or any static server
# then open http://localhost:8000/index.html
```

Notes:

- The service worker needs a secure context; `localhost` qualifies.
- Plain `.html` URLs always work. Extensionless app routes (e.g. `/notes`, `/docs`, `/slides`) require a host that maps them to the matching `.html` file; production hosting does this.
- **Static rendering works without any backend.** Account sign-in/sync, live collaboration, and AI Chat connect to Cloudflare Workers kept in [`cloudflare/`](cloudflare) (`auth.mjs`, `aichat.mjs`, `aichatimagegen.mjs`, `aichatsearch.mjs`) with secrets such as `JWT_SECRET` and `PASSWORD_PEPPER`. A local backend preview lives in [`localcloudflareworker/`](localcloudflareworker) and runs with Deno (`deno task worker`, `deno task preview`). These features degrade gracefully when the backend is absent; contributing to the static site does not require it.

---

## 🛠️ Development conventions

Keep changes consistent with the structure, naming, style, and patterns of the surrounding code.

- **Vanilla JavaScript only** — no framework, bundler, transpiler, or build step. The repository is served exactly as it is.
- **Static pages** — every route is a standalone HTML file pulling shared styles/scripts from `assets/`.
- **App pattern** — each app is `name.html` + `assets/styles/name.css` + `assets/scripts/name.js`; shared helpers live in `assets/scripts/` (e.g. `idb-storage.js`, `auth-client.js`, `auth-guard.js`, `sw-register.js`, `animationvisible.js`, `rightclick.js`, `activity-history.js`).
- **Cache busting** — when you change a shared stylesheet or script, bump its version query (e.g. `notes.js?v=1` → `notes.js?v=2`); there is no asset pipeline.
- **Content Security Policy** — CSP is declared in `_headers` *and* as a `<meta>` tag in every page. Don't add external scripts, styles, fonts, images, or network connections without updating the policy. Keep new pages' `<meta>` CSP in line with the others. No analytics or tracking.
- **Local-first storage** — data is written to IndexedDB first; keys are account-scoped (`acct:<account>:<key>`, `guest` when signed out); broadcast changes over `BroadcastChannel`. Don't break storage key names or the sync snapshot shape without flagging it. EmeraldSheets stays local and is not part of account sync.
- **Offline shell** — `sw.js` caches only `offline.html` plus a small shell list; it does not pre-cache app HTML, scripts, or data.
- **Service worker** — avoid breaking offline fallback behaviour.
- **Style** — match existing formatting, naming, and tone; keep it simple and readable. No new dependencies without a clear reason.

---

## 🔍 Code quality checks

There is no test suite or linter; verify manually before opening a PR:

- The page renders with **no console errors** in a current browser.
- Changes work at mobile widths and in both light and dark themes where applicable.
- Offline behaviour still works (`offline.html`, service worker) if you touch `sw.js` or shared shell assets.
- No new CSP violations; no external requests added silently.
- Stored data created before your change still loads (no destructive migrations).
- `localcloudflareworker` changes: `cd localcloudflareworker && deno task worker` / `deno task preview` still start cleanly.
- Broken links checked; `sitemap.xml` / `robots.txt` updated if routes change.

---

## 📚 Documentation

- Update [`README.md`](README.md) when structure, behaviour, or setup changes (project overview, pages table, storage notes, main files).
- Keep [`SECURITY.md`](SECURITY.md) accurate when security-relevant behaviour changes (CSP, storage scoping, sync, auth, what leaves the device).
- Update `docs.html` / `wiki.html` content when user-facing behaviour of the site or apps changes.
- New pages should follow existing `<head>`, meta CSP, and shared-script patterns, and be added to `sitemap.xml` where appropriate.

---

## 🔀 Pull request process

1. **Branch** from `main` with a short descriptive name.
2. **Keep PRs focused** — one logical change per PR; small is easier to review.
3. **Commit** with clear, imperative messages (no strict convention; match the repo's tone).
4. **Open the PR** with:
   - A concise title and description of *what* and *why*.
   - Steps to test, and screenshots/recordings for UI changes.
   - Notes on any storage, sync, CSP, offline, or backend implications.
5. **Respond to review**; address feedback and re-test after changes.
6. Keep the diff free of unrelated reformatting or generated noise.

By submitting a pull request, you confirm you have the right to contribute the work and that it will be distributed under the project's [license](LICENSE).

---

## 📜 License & attribution

EmeraldNetwork is licensed under the **GNU Affero General Public License v3.0 or later** (`AGPL-3.0-or-later`); see [LICENSE](LICENSE). Contributions are licensed under the same terms. Don't add code, assets, fonts, or images you don't have the right to license, and keep third-party attributions and license notices intact.

---

## 🛡️ Security

Found a vulnerability? **Do not open a public issue.** Report it privately per [SECURITY.md](SECURITY.md).

---

## 🤝 Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). Report unacceptable behaviour to [hello@emeraldnetwork.groups.id](mailto:hello@emeraldnetwork.groups.id).

---

## 💬 Questions

Open a [discussion](https://github.com/IceEmerald/EmeraldNetwork/discussions) or issue on GitHub, or email [hello@emeraldnetwork.groups.id](mailto:hello@emeraldnetwork.groups.id).

---

<div align="center">

Thanks for helping make EmeraldNetwork better 💚

</div>
