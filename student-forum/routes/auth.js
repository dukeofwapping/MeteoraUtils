const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');

const router = express.Router();

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.get('/register', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('register', { title: 'Register', error: null, values: {} });
});

router.post('/register', (req, res) => {
  const username = (req.body.username || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';
  const values = { username, email };

  const fail = (msg) => res.status(400).render('register', { title: 'Register', error: msg, values });

  if (!USERNAME_RE.test(username)) return fail('Username must be 3-20 chars, letters/numbers/underscore.');
  if (!EMAIL_RE.test(email))       return fail('Please enter a valid email.');
  if (password.length < 8)         return fail('Password must be at least 8 characters.');

  const existing = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(username, email);
  if (existing) return fail('Username or email already in use.');

  // First registered user becomes admin if no admin exists yet
  const hasAdmin = db.prepare("SELECT 1 AS x FROM users WHERE role = 'admin' LIMIT 1").get();
  const role = hasAdmin ? 'member' : 'admin';

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(
    'INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)'
  ).run(username, email, hash, role);

  req.session.user = { id: result.lastInsertRowid, username, role };
  const dest = req.session.returnTo || '/';
  delete req.session.returnTo;
  res.redirect(dest);
});

router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('login', { title: 'Log in', error: null, values: {} });
});

router.post('/login', (req, res) => {
  const identifier = (req.body.identifier || '').trim();
  const password = req.body.password || '';
  const user = db.prepare(
    'SELECT id, username, password_hash, role FROM users WHERE username = ? OR email = ?'
  ).get(identifier, identifier.toLowerCase());

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(400).render('login', {
      title: 'Log in',
      error: 'Invalid username/email or password.',
      values: { identifier },
    });
  }

  req.session.user = { id: user.id, username: user.username, role: user.role };
  const dest = req.session.returnTo || '/';
  delete req.session.returnTo;
  res.redirect(dest);
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

module.exports = router;
