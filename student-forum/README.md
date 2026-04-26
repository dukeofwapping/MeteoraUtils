# Student Forum

A self-contained student community forum, modelled on The Student Room. Built
to run from a single Node process with SQLite — no external services required.

Revenue model: **advertising**. The site has three configurable ad slots
(header banner, sidebar, in-thread) managed from `/admin/ads`. Drop in any
HTML — Google AdSense, direct ad code, sponsored content — and active ads in
each slot are picked at random per page view.

## Tech

- Node.js + Express
- SQLite via `better-sqlite3` (single file, zero setup) + FTS5 for search
- EJS templates, server-rendered
- Sessions stored in SQLite (`connect-sqlite3`), passwords hashed with `bcryptjs`
- `helmet` for sensible security headers

## Quick start

```bash
cd student-forum
cp .env.example .env       # edit SESSION_SECRET, etc.
npm install
npm run seed               # creates data/forum.db with categories, demo content
npm start                  # http://localhost:3000
```

Demo accounts created by the seed:

- `admin` / `admin1234` (admin)
- `sally_h` / `member123` (member)

The first user to register on a fresh database becomes the admin automatically.

### Useful scripts

- `npm start` — run the server
- `npm run seed` — populate categories + demo data (idempotent)
- `npm run reset` — wipe the database and re-seed (destructive)

## Features

- **Forums**: 5 top-level categories, ~20 sub-forums covering uni, study help,
  careers, life, and meta. Edit `scripts/seed.js` to change them.
- **Threads & posts**: pagination, view counts, last-post tracking, post
  numbering, lockable threads.
- **Accounts**: register/login with username or email, bcrypt-hashed passwords,
  30-day sessions, basic role system (`member` / `admin`).
- **Search**: full-text search over thread titles via SQLite FTS5.
- **Ads (revenue)**: three slots wired into the layout. Manage live from
  `/admin/ads` — paste any HTML.
- **Admin dashboard**: site stats and ad management at `/admin`.

## Deployment notes

This runs anywhere Node 18+ runs. Suggested setups:

- **Render / Railway / Fly.io / Hetzner box** — `npm install && npm start`
  behind their TLS proxy. Set `SECURE_COOKIES=true` and a strong
  `SESSION_SECRET`. Mount a persistent volume at `data/` so the SQLite file
  survives restarts.
- **systemd on a VPS** — point a unit at `node server.js`, put nginx in front
  for TLS. Same `data/` persistence requirement.
- **Backups**: copy `data/forum.db` regularly. `sqlite3 data/forum.db ".backup data/backup.db"`
  is safe while the server is running.

## Going from MVP → business

The codebase is intentionally small so you can move fast. Likely next steps,
in roughly the order they pay back:

1. **Get traffic** — SEO sitemap (`/sitemap.xml`), thread URLs with slugs
   (`/t/123-cambridge-medicine-interview`), and a robots.txt.
2. **Sign up for an ad network** — Google AdSense is the fastest start; a
   direct-sales approach (selling banners to UCAS / Unifrog / textbook
   companies) pays more once you have traffic.
3. **Email confirmation + password reset** — Postmark / Resend / AWS SES.
4. **Rate limiting & spam controls** — `express-rate-limit`, hCaptcha on
   register, basic word filters.
5. **Moderation tools** — soft-delete posts, ban users, report flow.
6. **Rich text** — switch the textarea to a Markdown editor (server-side
   render with `marked` + `dompurify`).
7. **Notifications** — "subscribed to thread" emails / on-site bell.

## Project layout

```
student-forum/
├── server.js              # express bootstrap
├── db.js                  # sqlite + schema (auto-created)
├── lib/ads.js             # picks a random active ad per slot
├── middleware/auth.js     # requireLogin / requireAdmin
├── routes/
│   ├── auth.js            # /register, /login, /logout
│   ├── forums.js          # /, /f/:slug, /f/:slug/new
│   ├── threads.js         # /t/:id, /t/:id/reply
│   ├── search.js          # /search
│   └── admin.js           # /admin, /admin/ads
├── views/                 # EJS templates
├── public/css/style.css   # all styling
└── scripts/seed.js        # seed categories, demo users, demo threads, ads
```

## Safety / security notes

- Helmet's CSP is **off** because admin-supplied ad HTML may include
  arbitrary scripts/iframes from ad networks. Only admins can write ad HTML,
  but treat the admin role as fully privileged.
- User-submitted post content is rendered with EJS's escaped output (`<%= %>`),
  so no XSS via posts. Ad HTML is rendered with raw output (`<%- %>`) by
  design — admin only.
- Password hashing uses bcrypt with cost 10. Bump in `routes/auth.js` if you
  want.
- Set `SECURE_COOKIES=true` in production behind HTTPS.
