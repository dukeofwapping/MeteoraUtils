require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const helmet = require('helmet');

const db = require('./db'); // ensures schema is created
const { pickAd } = require('./lib/ads');

const authRoutes    = require('./routes/auth');
const forumRoutes   = require('./routes/forums');
const threadRoutes  = require('./routes/threads');
const searchRoutes  = require('./routes/search');
const adminRoutes   = require('./routes/admin');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Helmet — keep CSP off because admin-supplied ad HTML may include arbitrary
// scripts/iframes from ad networks (Google AdSense etc.).
app.use(helmet({ contentSecurityPolicy: false }));

app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '7d' }));

app.use(session({
  store: new SQLiteStore({ db: 'sessions.db', dir: path.join(__dirname, 'data') }),
  secret: process.env.SESSION_SECRET || 'dev-only-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.SECURE_COOKIES === 'true',
    maxAge: 1000 * 60 * 60 * 24 * 30, // 30 days
  },
}));

// Make common locals available to every view
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.siteName    = process.env.SITE_NAME || 'The Student Forum';
  res.locals.siteTagline = process.env.SITE_TAGLINE || 'The UK\'s biggest student community';
  res.locals.ad          = pickAd; // call from templates as ad('header') etc.
  res.locals.formatDate  = (d) => {
    if (!d) return '';
    const dt = new Date(d.endsWith && d.endsWith('Z') ? d : d + 'Z');
    const diff = Date.now() - dt.getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1)    return 'just now';
    if (m < 60)   return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24)   return `${h}h ago`;
    const days = Math.floor(h / 24);
    if (days < 30) return `${days}d ago`;
    return dt.toISOString().slice(0, 10);
  };
  next();
});

app.use('/', authRoutes);
app.use('/', forumRoutes);
app.use('/', threadRoutes);
app.use('/', searchRoutes);
app.use('/', adminRoutes);

app.use((req, res) => {
  res.status(404).render('error', { title: 'Not found', message: 'Page not found.' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', { title: 'Error', message: 'Something went wrong.' });
});

const PORT = parseInt(process.env.PORT, 10) || 3000;
app.listen(PORT, () => console.log(`Student forum listening on http://localhost:${PORT}`));
