<div align="center">

<img src="assets/images/ui/favicon.webp" alt="EmeraldNetwork Logo" width="60" />

# Contributing to EmeraldNetwork

</div>

Thanks for your interest in contributing! EmeraldNetwork is browser-based apps, maintained by [IceEmerald](https://github.com/IceEmerald). This guide explains how to report problems and suggest changes.

By participating in this project, you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md). Contributions are accepted under the project's [license](LICENSE).

---

## Reporting bugs

- Search [existing issues](https://github.com/IceEmerald/EmeraldNetwork/issues) first to avoid duplicates.
- Open a new issue with:
  1. A clear title and description.
  2. Steps to reproduce.
  3. Expected vs. actual behaviour.
  4. The page/app and route involved (e.g. `notes.html`, `docs.html`).
  5. Browser and version, OS, and any console errors.
  6. Screenshots or recordings where helpful; a minimal reproduction is a plus.
- Only the latest `main` is supported; confirm the issue still reproduces there.

**Security vulnerabilities are different:** please do **not** open a public issue, pull request, or discussion. Follow [SECURITY.md](SECURITY.md) to report privately.

---

## Suggesting features

- Check existing issues first.
- Explain the problem, the proposed behaviour, and who it helps; note any alternatives you considered.
- Keep scope small and flag anything that would require a build step, a framework, new third-party scripts/fonts, new network calls, storage changes, or Content-Security-Policy changes.

---

## Documentation

- Update [`README.md`](README.md) when structure, behaviour, or setup changes (project overview, pages table, storage notes, main files).
- Keep [`SECURITY.md`](SECURITY.md) accurate when security-relevant behaviour changes (CSP, storage scoping, sync, auth, what leaves the device).
- Update `wiki.html` content when user-facing behaviour of the site or apps changes.
- New pages should follow the current patterns: global `styles.css` plus one `<page>.css`, shared scripts under `assets/scripts/shared/` and page scripts under `assets/scripts/<page>/`, the standard `<head>` with meta CSP, canonical and social-preview tags, and no inline `<style>`/`<script>` blocks or inline `style=` attributes. Add new public pages to `sitemap.xml` where appropriate.

---

## Verifying changes

- Run `node --check` on every changed `.js`/`.mjs` file.
- Load the affected page(s) locally and confirm there are no console errors and the layout is unchanged.
- If present locally, `node localcloudflareworker/optimize-gates.mjs` runs the maintainer gate suite (links, duplicate IDs, CSS structure, helper unit tests, collab checks).

---

## Questions

Open a [discussion](https://github.com/IceEmerald/EmeraldNetwork/discussions) or issue on GitHub, or email [hello@emeraldnetwork.groups.id](mailto:hello@emeraldnetwork.groups.id).

---

<div align="center">

Thanks for helping make EmeraldNetwork better

</div>