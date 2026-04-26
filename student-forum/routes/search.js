const express = require('express');
const db = require('../db');

const router = express.Router();

router.get('/search', (req, res) => {
  const q = (req.query.q || '').trim();
  let results = [];

  if (q && q.length >= 2) {
    // Use FTS5 prefix search; sanitise to avoid syntax errors from operators.
    const safe = q.replace(/["'*()]/g, ' ').trim();
    if (safe) {
      const ftsQuery = safe.split(/\s+/).map(w => `${w}*`).join(' ');
      try {
        results = db.prepare(`
          SELECT t.id, t.title, t.last_post_at,
                 f.slug AS forum_slug, f.name AS forum_name,
                 u.username AS author_username,
                 (SELECT COUNT(*) FROM posts p WHERE p.thread_id = t.id) AS post_count
          FROM threads_fts fts
          JOIN threads t ON t.id = fts.rowid
          JOIN forums f  ON f.id = t.forum_id
          JOIN users u   ON u.id = t.user_id
          WHERE threads_fts MATCH ?
          ORDER BY t.last_post_at DESC
          LIMIT 50
        `).all(ftsQuery);
      } catch (e) {
        results = [];
      }
    }
  }

  res.render('search', { title: q ? `Search: ${q}` : 'Search', q, results });
});

module.exports = router;
