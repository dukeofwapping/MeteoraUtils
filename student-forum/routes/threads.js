const express = require('express');
const db = require('../db');
const { requireLogin } = require('../middleware/auth');

const router = express.Router();

router.get('/t/:id', (req, res) => {
  const thread = db.prepare(`
    SELECT t.*, u.username AS author_username, f.slug AS forum_slug, f.name AS forum_name,
           c.slug AS category_slug, c.name AS category_name
    FROM threads t
    JOIN users u      ON u.id = t.user_id
    JOIN forums f     ON f.id = t.forum_id
    JOIN categories c ON c.id = f.category_id
    WHERE t.id = ?
  `).get(req.params.id);
  if (!thread) return res.status(404).render('error', { title: 'Not found', message: 'Thread not found.' });

  db.prepare('UPDATE threads SET view_count = view_count + 1 WHERE id = ?').run(thread.id);

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = 20;
  const offset = (page - 1) * perPage;

  const posts = db.prepare(`
    SELECT p.*, u.username, u.role, u.bio, u.created_at AS user_joined,
      (SELECT COUNT(*) FROM posts pp WHERE pp.user_id = u.id) AS post_count
    FROM posts p
    JOIN users u ON u.id = p.user_id
    WHERE p.thread_id = ?
    ORDER BY p.created_at
    LIMIT ? OFFSET ?
  `).all(thread.id, perPage, offset);

  const total = db.prepare('SELECT COUNT(*) AS c FROM posts WHERE thread_id = ?').get(thread.id).c;
  const totalPages = Math.max(1, Math.ceil(total / perPage));

  res.render('thread', { title: thread.title, thread, posts, page, totalPages });
});

router.post('/t/:id/reply', requireLogin, (req, res) => {
  const thread = db.prepare('SELECT * FROM threads WHERE id = ?').get(req.params.id);
  if (!thread) return res.status(404).render('error', { title: 'Not found', message: 'Thread not found.' });
  if (thread.is_locked) return res.status(403).render('error', { title: 'Locked', message: 'Thread is locked.' });

  const body = (req.body.body || '').trim();
  if (body.length < 1 || body.length > 20000) {
    return res.redirect(`/t/${thread.id}`);
  }

  const tx = db.transaction(() => {
    db.prepare('INSERT INTO posts (thread_id, user_id, body) VALUES (?, ?, ?)')
      .run(thread.id, req.session.user.id, body);
    db.prepare('UPDATE threads SET last_post_at = CURRENT_TIMESTAMP WHERE id = ?').run(thread.id);
  });
  tx();

  // Jump to last page so the new reply is visible
  const total = db.prepare('SELECT COUNT(*) AS c FROM posts WHERE thread_id = ?').get(thread.id).c;
  const lastPage = Math.max(1, Math.ceil(total / 20));
  res.redirect(`/t/${thread.id}?page=${lastPage}#bottom`);
});

module.exports = router;
