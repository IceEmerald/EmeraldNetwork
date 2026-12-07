<div align="center">

<img src="assets/images/favicon.webp" alt="EmeraldNetwork Logo" width="80" />

# EmeraldNetwork

Empowering the World Through Innovative Networks, Shaping the Future of Connection, Intelligence, and Digital Possibility.

Built and maintained by [IceEmerald](https://github.com/IceEmerald).

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)

[![Website](https://img.shields.io/website?url=https%3A%2F%2Femeraldnetwork.groups.id&style=for-the-badge&label=status)](https://emeraldnetwork.groups.id)
[![Last Commit](https://img.shields.io/github/last-commit/IceEmerald/EmeraldNetwork?style=for-the-badge)](https://github.com/IceEmerald/EmeraldNetwork/commits)

</div>

---

## Project overview

EmeraldNetwork is a static, multi-page website that also hosts a set of browser-based productivity apps. Every public page is a plain HTML file, and the apps are driven by vanilla JavaScript with no framework, bundler, or build step — the repository is served exactly as it is.

The site is organised in four layers:

- **Public pages** — home, about, products, wiki, status, legal pages, and the 404/offline fallbacks.
- **Browser apps** — EmeraldSuite (Notes, Docs, Slides, Sheets), Flowchart, Decide, Drive, and AI Chat with live voice.
- **Account layer** — sign-in, session handling, device list, activity history, and background sync for supported app data.
- **Offline shell** — a service worker that keeps a small set of shared assets cached and shows an offline page when navigation fails.

Most work is saved locally first. When you are signed in and online, supported data is synced to your account so it can follow you to another device. EmeraldSheets is the exception: workbooks stay in the browser where they were created and are moved by export/import.

---

## Pages

| File | Purpose |
|------|---------|
| [`index.html`](index.html) | Home — hero, news carousel, products and about sections |
| [`about.html`](about.html) | About EmeraldNetwork |
| [`products.html`](products.html) | Product catalog |
| [`wiki.html`](wiki.html) | Searchable help wiki for the site, apps and account |
| [`account.html`](account.html) | Sign in / register and the account dashboard |
| [`drive.html`](drive.html) | Drive — files, folders, starred, shared and trash views |
| [`emeraldsuite.html`](emeraldsuite.html) | EmeraldSuite hub — one library across Notes, Docs, Slides and Sheets |
| [`notes.html`](notes.html) | EmeraldNotes — rich text, to-dos, tables, drawing and live sharing |
| [`docs.html`](docs.html) | EmeraldDocs — paginated word processor with PDF/HTML/TXT export |
| [`slides.html`](slides.html) | EmeraldSlides — decks, themes, presenter notes and PPTX export |
| [`sheets.html`](sheets.html) | EmeraldSheets — formulas, charts and XLSX/CSV import/export |
| [`flowchart.html`](flowchart.html) | EmeraldStudio Flowchart — visual programs with run, step and debug |
| [`decide.html`](decide.html) | EmeraldStudio Decide — yes/no, choice and rubric-score decisions over shared text and media |
| [`aichat.html`](aichat.html) | EmeraldBot AI Chat — text chat, attachments, search, images and live voice |
| [`status.html`](status.html) | System status — uptime, incidents and maintenance |
| [`discordemeraldbot.html`](discordemeraldbot.html) | Discord bot overview |
| [`discordemeraldbotcmds.html`](discordemeraldbotcmds.html) | Discord bot command reference |
| [`emeraldessentialsplugin.html`](emeraldessentialsplugin.html) | EmeraldEssentials Minecraft plugin page |
| [`privacy.html`](privacy.html) | Privacy Policy |
| [`terms.html`](terms.html) | Terms of Use |
| [`404.html`](404.html) | Not-found fallback |
| [`offline.html`](offline.html) | Offline response used by the service worker |

---

## How it works

### Static-first pages

Each route is a standalone HTML document that pulls in shared styles and scripts from `assets/`. Navigation is plain links, and most pages add the same small helpers: scroll animations, the right-click menu, the dropdown, the footer year, activity history, and service-worker registration.

Script and stylesheet URLs often carry a version query (for example `notes.js?v=1` or `account.css?v=73`) so updated files bypass stale browser caches. There is no asset pipeline that rewrites these references.

### Browser apps and storage

The apps keep their data in the browser through [`assets/scripts/idb-storage.js`](assets/scripts/idb-storage.js):

| Storage | Used by |
|---------|---------|
| IndexedDB `emeraldcore.storage.suite` | Notes, Docs, Slides, Flowchart, AI Chat, Drive metadata |
| IndexedDB `emeraldcore.storage.suite.sheets` | Sheets workbooks |
| `localStorage` | Small UI preferences, themes, collapsed sidebars, auth session and return URLs |
| `BroadcastChannel` (`emeraldcore.storage.suite`) | Cross-tab updates |

Storage keys are account-scoped (`acct:<account>:<key>`), with a `guest` scope when nobody is signed in. The shared database is what lets the Suite hub and Drive list files produced by the individual apps. Sheets uses its own database because workbooks are structured differently, which is also why Sheets is not part of account sync.

### Account and sync

[`assets/scripts/auth-client.js`](assets/scripts/auth-client.js) owns the session and the sync loop. It saves changes locally first, then syncs supported data while signed in and online. Sync is debounced, backs off after failures, polls periodically, and retries when connectivity returns. A sync snapshot includes supported Notes, Docs, Slides, Flowchart and AI Chat data plus profile data.

[`assets/scripts/auth-guard.js`](assets/scripts/auth-guard.js) protects the app routes (`/notes`, `/docs`, `/slides`, `/sheets`, `/flowchart`, `/drive`, `/aichat`, `/emeraldsuite`, `/search`, `/services`). A signed-out visitor is redirected to `/account.html?redirect=…` and returned to the requested page after signing in. The guard also includes a mobile-device exception for Flowchart on small screens.

The account page also handles Google sign-in, profile details, the signed-in device list, activity history, storage estimates, and exporting or resetting account data.

### Offline behaviour

[`sw.js`](sw.js) uses a network-first strategy for page navigations and falls back to [`offline.html`](offline.html) when the request fails. It caches the offline page plus a short list of shared shell assets, but it deliberately does **not** pre-cache app HTML, app scripts, or app data. An app that is already open can keep using its loaded browser-side features; a cold offline navigation shows the offline page. Account sync and connected features need a network connection.

### Cross-tab and deep links

The storage adapter broadcasts changes, so the same note can be open in two tabs and both stay in step. Files can also be opened directly with `?owned=<file-id>` (for example `/notes?owned=note_…`); the hub and Drive build these links through their **Copy link** action. Sheets links only work in a browser that already holds that workbook.

### Security and hosting files

- [`_headers`](_headers) sets the Content Security Policy, `X-Frame-Options`, `X-Content-Type-Options`, HSTS, `Referrer-Policy`, and `Permissions-Policy`. The same CSP and referrer policy are also declared as `<meta>` tags in each page so they still apply on hosts that do not read `_headers`.
- [`robots.txt`](robots.txt) and [`sitemap.xml`](sitemap.xml) describe the public site to crawlers.
- [`CNAME`](CNAME) points the site at `emeraldnetwork.groups.id`.

---

## Main files and folders

```text
.
├── assets/
│   ├── data/          # status.emeraldcore, icons.emeraldcore
│   ├── images/        # site imagery, favicons and per-product folders
│   ├── scripts/       # shared helpers + one main script per app
│   └── styles/        # shared style.css + one stylesheet per app
├── *.html             # one file per page, see the Pages table
├── sw.js              # service worker (offline fallback + shell cache)
├── _headers           # static-host security headers
├── robots.txt
├── sitemap.xml
├── CNAME
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── LICENSE
├── SECURITY.md
└── README.md
```

Each app follows the same pattern: a page (`notes.html`), a stylesheet (`assets/styles/notes.css`), and a script (`assets/scripts/notes.js`). Shared behaviour lives in the smaller scripts under `assets/scripts/` — for example `animationvisible.js`, `rightclick.js`, `activity-history.js`, `sw-register.js`, `idb-storage.js`, `auth-client.js` and `auth-guard.js`.

---

## 📜 License

EmeraldNetwork is free software: you can redistribute it and/or modify it under the terms of the **GNU Affero General Public License** as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. SPDX: [`AGPL-3.0-or-later`](https://spdx.org/licenses/AGPL-3.0-or-later.html).

Copyright (C) 2026 [IceEmerald](https://github.com/IceEmerald).

The program is distributed in the hope that it will be useful, but **WITHOUT ANY WARRANTY**; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the [LICENSE](LICENSE) file for the full terms.

Under section 13 of the license, if you run a **modified** version that users interact with over a network, you must prominently offer those users the corresponding source code of your modified version. This repository's own source is available at [github.com/IceEmerald/EmeraldNetwork](https://github.com/IceEmerald/EmeraldNetwork).

Contributing is covered by [CONTRIBUTING.md](CONTRIBUTING.md); community standards are in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md); security reporting is in [SECURITY.md](SECURITY.md).

---

<div align="center">

Made with 💚 by [IceEmerald](https://github.com/IceEmerald)

</div>
