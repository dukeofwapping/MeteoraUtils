const express = require('express');
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(requireAdmin);

router.get('/admin', (req, res) => {
  const counts = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM users)   AS users,
      (SELECT COUNT(*) FROM threads) AS threads,
      (SELECT COUNT(*) FROM posts)   AS posts,
      (SELECT COUNT(*) FROM ads WHERE is_active = 1) AS active_ads
  `).get();
  res.render('admin/dashboard', { title: 'Admin', counts });
});

router.get('/admin/ads', (req, res) => {
  const ads = db.prepare('SELECT * FROM ads ORDER BY slot, id').all();
  res.render('admin/ads', { title: 'Manage ads', ads, error: null });
});

router.post('/admin/ads', (req, res) => {
  const slot = (req.body.slot || '').trim();
  const name = (req.body.name || '').trim();
  const html = (req.body.html || '').trim();
  if (!['header', 'sidebar', 'in-thread'].includes(slot) || !name || !html) {
    const ads = db.prepare('SELECT * FROM ads ORDER BY slot, id').all();
    return res.status(400).render('admin/ads', {
      title: 'Manage ads',
      ads,
      error: 'Slot, name and HTML are required. Slot must be header, sidebar, or in-thread.',
    });
  }
  db.prepare('INSERT INTO ads (slot, name, html, is_active) VALUES (?, ?, ?, 1)').run(slot, name, html);
  res.redirect('/admin/ads');
});

router.post('/admin/ads/:id/toggle', (req, res) => {
  db.prepare('UPDATE ads SET is_active = 1 - is_active WHERE id = ?').run(req.params.id);
  res.redirect('/admin/ads');
});

router.post('/admin/ads/:id/delete', (req, res) => {
  db.prepare('DELETE FROM ads WHERE id = ?').run(req.params.id);
  res.redirect('/admin/ads');
});

module.exports = router;
