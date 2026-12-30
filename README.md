# About-Me — Fayzulloh Shukurov portfolio

Personal freelance portfolio of **Fayzulloh Shukurov**, Web Developer & Digital Solutions Developer, plus the **DDLC Education CRM** case study. The site is available in **Uzbek, English (default), and Russian**.

The site is plain static HTML, CSS, and JavaScript — no build step, no framework — hosted on Vercel. The Telegram bot (`/api/bot`) manages the site content (portrait, certificates, playlist, and projects); visit analytics live in `/api/track`.

## Structure

| Path | Purpose |
| --- | --- |
| `index.html` | Homepage: hero, about, services, projects (4 built-in + bot-added), CRM highlight, tech stack, process, contact |
| `crm.html` | DDLC Education CRM case study — served at `/crm` via `cleanUrls` |
| `assets/css/styles.css` | Full design system, responsive rules, reduced-motion support |
| `assets/js/i18n.js` | UZ / EN / RU dictionaries + language engine (`data-i18n*` hooks, persistence, `PI18N`) |
| `assets/js/main.js` | Navigation, scroll reveal, `SITE_DATA` rendering (certificates + bot projects + count), form prefill, copy-to-clipboard, `mailto:` inquiry form, analytics |
| `assets/js/config.js` | Editable placeholder config (CRM desktop demo link) |
| `assets/favicon.svg`, `favicon.ico` | FS monogram favicon (SVG + legacy ICO fallback) |
| `assets/img/` | Real project screenshots + `og-cover.jpg` (1200×630 social card) |
| `assets/img/projects/` | Built-in project screenshots + screenshots uploaded through the bot (`bot-<slug>-<ts>.*`) |
| `api/bot.js`, `api/track.js`, `api/_lib.js` | Vercel serverless functions (Telegram webhook + visit counter) |
| `Image/`, `music/` | Media managed by the Telegram bot |
| `robots.txt`, `sitemap.xml`, `vercel.json` | SEO + hosting config |
| `.htaccess` | Apache fallback for the legacy Hostra FTP mirror (`/crm` → `crm.html`) |

## Languages (UZ / EN / RU)

- English is the source language written directly in the HTML; `assets/js/i18n.js` translates the page on load using the UZ and RU dictionaries (text nodes, attributes, and explicit `data-i18n`, `data-i18n-html`, `data-i18n-attr` hooks).
- The header (desktop) and mobile menu contain a `UZ | EN | RU` switcher. The chosen language is stored in `localStorage.lang`; `?lang=uz|en|ru` in the URL takes precedence and is then remembered.
- `<html lang>`, `og:locale`, meta titles/descriptions, and `aria-label`s are updated at runtime. Bot-added projects and newly added certificates are shown exactly as entered.
- Dynamic strings rendered by `main.js` go through `window.PI18N.t(key, fallback, vars)`. Adding a key means adding it to both `uz` and `ru` in `assets/js/i18n.js`.

## Configuration placeholder

Edit `assets/js/config.js`:

```js
window.PORTFOLIO_CONFIG = {
  crm: {
    desktopDemoUrl: "",            // set a real URL to show the desktop demo button on /crm
    desktopDemoLabel: "Open desktop demo"
  }
};
```

While `desktopDemoUrl` is empty, the CRM page shows an honest "Coming soon" placeholder for the desktop edition. Setting a non-empty URL unhides the button, applies the URL, and hides the pending note.

## Built-in projects

The projects section always shows **4 built-in projects** as static cards in `index.html`:

1. **AgroServ** — Live product
2. **Ta'limIjro** — Live product
3. **Telegram Monitoring Bot** — Live on Telegram
4. **DDLC Education CRM** — Pilot-ready

They cannot be removed from the bot (numbered 1–4). Projects added through the bot are appended after them, starting at #5, and the **Total projects** badge (`[data-project-count]`) updates automatically to the number of cards rendered.

## Telegram bot & analytics compatibility

`index.html` contains the bot-managed block `/*DATA_START*/var SITE_DATA={...};/*DATA_END*/`. Keep both markers, the `var SITE_DATA=` prefix, and the single-line JSON intact — `/api/bot` reads and rewrites this block.

`SITE_DATA` shape:

```json
{
  "v": 4,
  "photo": "Image/portfolio-rasm.jpg",
  "certs": [{ "t": "Certificate name", "d": "Description" }],
  "tracks": [{ "t": "Title", "a": "Artist", "s": "music/file.mp3" }],
  "projects": [
    {
      "id": "p-...",
      "name": "Project name",
      "cat": "Category · Type",
      "status": "live | dev | pilot | demo",
      "problem": "Short text",
      "solution": "Short text",
      "features": ["..."],
      "tech": ["..."],
      "demo": "https://...",
      "github": "https://...",
      "img": "/assets/img/projects/bot-<slug>-<ts>.jpg"
    }
  ]
}
```

### Bot commands (owner only)

| Command | Action |
| --- | --- |
| `/start`, `/help` | Command list |
| `/loyiha` | Start the project wizard (10 steps: name → category → status → problem → solution → features → tech → demo → GitHub → screenshot) |
| `/otkaz` | Skip the current optional step (at the screenshot step: finish without an image) |
| `/bekor` | Cancel the wizard |
| `/loyihalar` | List all projects with the total count (built-in 1–4 + bot-added 5+) |
| `/loyiha_ochir N` | Delete bot-added project #N (refuses 1–4; also removes its uploaded screenshot) |
| Photo (no draft) | Replace the portrait (`Image/portfolio-rasm.jpg`) and bump `SITE_DATA.v` |
| Audio / MP3 | Add a track to `music/` and `SITE_DATA.tracks` (caption `Title - Artist` overrides metadata) |
| `/sertifikat Nom \| Izoh`, `/sertifikatlar`, `/sertifikat_ochir N` | Add / list / remove certificates |
| `/qoshiqlar`, `/qoshiq_ochir N` | List / remove tracks (also deletes the MP3) |
| `/stat`, `/xabar on\|off`, `/diag`, `/sync` | Analytics stats, visit notifications, diagnostics, manual Hostra sync |

- During an active wizard the draft is stored in Redis as `project:draft` (TTL 3600 s, refreshed on every step). Only `/loyiha`, `/otkaz`, and `/bekor` are accepted; other commands, audio, and photos (before the screenshot step) receive a reminder with the current question. Drafts expire on their own after an hour.
- Wizard text is stored as plain text. `main.js` renders bot projects with DOM `textContent`, validates URLs (`http`/`https` only), only accepts local screenshots under `/assets/img/projects/`, and shows an initial-letter placeholder when a project has no screenshot or the image fails to load.
- `main.js` renders certificates from `SITE_DATA.certs` into `#certs` (translated for the built-in labels, shown as entered for new ones), bot projects after the 4 static cards, and cache-busts the portrait from `SITE_DATA.photo` + `?v=N` on `.fr img`.
- The playlist/player UI is intentionally retired, but `SITE_DATA.tracks` and the `music/` files are kept so the bot's music commands keep working.
- The bot favicon override was removed; the favicon is always `assets/favicon.svg`.
- Analytics posts to `https://about-me-kohl-theta.vercel.app/api/track` only on the production hostname (skipped on `localhost`/`127.0.0.1` and `file:`), updating `#vc` / `#vcw` in the footer.
- The contact form opens the visitor's email app (`mailto:`) with a prepared message. Nothing is stored on the site.

## Local preview

Serve the repository root with any static server and open `/`:

```bash
npx vercel dev          # matches production routing (clean URLs + functions)
# or
npx serve .             # static preview; open / or /crm.html
```

Pages use root-relative URLs (`/assets/...`, `/crm`), so open the site from the server root, not from `file://`.

Test language switching with `/?lang=uz`, `/?lang=en`, `/?lang=ru` (and the same on `/crm`).

## Deployment

- **Vercel (production):** push to `main` or run `vercel deploy --prod`. `vercel.json` enables `cleanUrls` (`/crm` → `crm.html`) and keeps the `api/bot.js` function config.
- **Hostra FTP mirror (legacy):** `.github/workflows/deploy.yml` uploads the repository over FTP on each push. `.htaccess` maps `/crm` to `crm.html` on Apache hosts.

Canonical origin: `https://about-me-kohl-theta.vercel.app/`
