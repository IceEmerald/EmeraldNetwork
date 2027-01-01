<div align="center">

<img src="assets/images/ui/favicon.webp" alt="EmeraldNetwork Logo" width="80" />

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

EmeraldNetwork is a static, multi-page website that also hosts a set of browser-based productivity apps. Pages are plain HTML, and the apps are written in vanilla JavaScript with no framework, bundler, or build step, so the repository is served exactly as it is.

What you will find here:

- **Public pages**: home, about, products, wiki, status, and legal pages, along with the 404 and offline fallbacks.
- **Browser apps**: EmeraldSuite (Notes, Docs, Slides, Sheets), Flowchart, Decide, Drive, and AI Chat with live voice.
- **Account**: sign-in, device management, activity history, and background sync.
- **Offline support**: a service worker that caches shared assets and serves an offline page when navigation fails.

Your work is saved locally first. When you are signed in and online, supported data syncs to your account so you can continue on another device.

---

## Pages

| File | Purpose |
|------|---------|
| [`index.html`](index.html) | Home (hero, news carousel, featured products, and about sections) |
| [`about.html`](about.html) | About EmeraldNetwork (story, mission, and values) |
| [`products.html`](products.html) | Product catalog |
| [`wiki.html`](wiki.html) | Searchable help wiki for the site, apps, and account |
| [`account.html`](account.html) | Sign in / register and the account dashboard (profile, devices, security, data, and storage) |
| [`drive.html`](drive.html) | Drive (files, folders, starred, shared, and trash views) |
| [`emeraldsuite.html`](emeraldsuite.html) | EmeraldSuite hub (one library across Notes, Docs, Slides, and Sheets) |
| [`notes.html`](notes.html) | EmeraldNotes (rich text, to-dos, tables, drawing, and live sharing) |
| [`docs.html`](docs.html) | EmeraldDocs (paginated word processor with PDF, DOCX, ODT, HTML, and TXT export) |
| [`slides.html`](slides.html) | EmeraldSlides (decks, themes, templates, presenter notes, and PPTX/PDF export) |
| [`sheets.html`](sheets.html) | EmeraldSheets (formulas, charts, and XLSX/CSV import/export) |
| [`flowchart.html`](flowchart.html) | EmeraldStudio Flowchart (visual programs with run, step, and debug) |
| [`decide.html`](decide.html) | EmeraldStudio Decide (yes/no, choice, and rubric-score decisions over shared text and media) |
| [`aichat.html`](aichat.html) | EmeraldBot AI Chat (text chat, attachments, search, images, and live voice) |
| [`status.html`](status.html) | System status (uptime, incidents, and maintenance) |
| [`discordemeraldbot.html`](discordemeraldbot.html) | Discord bot overview |
| [`discordemeraldbotcmds.html`](discordemeraldbotcmds.html) | Discord bot command reference |
| [`emeraldessentialsplugin.html`](emeraldessentialsplugin.html) | EmeraldEssentials Minecraft plugin page |
| [`privacy.html`](privacy.html) | Privacy Policy |
| [`terms.html`](terms.html) | Terms of Use |
| [`404.html`](404.html) | Not-found fallback |
| [`offline.html`](offline.html) | Offline response used by the service worker |

---

## Main files and folders

```text
.
├── assets/
│   ├── data/          # status.emeraldcore, icons.emeraldcore
│   ├── images/
│   │   ├── content/   # indexed imagery (news, wiki, product shots)
│   │   └── ui/        # icons, avatars, empty states, backgrounds (noindex)
│   ├── scripts/
│   │   ├── shared/    # auth, storage, collab, and table helpers
│   │   └── <page>/    # one folder of JS per app page
│   └── styles/        # global styles.css + one <page>.css per page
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

---

<div align="center">

Made with 💚 by [IceEmerald](https://github.com/IceEmerald)

</div>
