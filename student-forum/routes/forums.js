const express = require('express');
const db = require('../db');
const { requireLogin } = require('../middleware/auth');

const router = express.Router();

// Homepage — list categories with their forums and stats
router.get('/', (req, res) => {
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order, name').all();

  const forumsStmt = db.prepare(`
    SELECT
      f.*,
      (SELECT COUNT(*) FROM threads t WHERE t.forum_id = f.id)            AS thread_count,
      (SELECT COUNT(*) FROM posts p JOIN threads t ON t.id = p.thread_id
        WHERE t.forum_id = f.id)                                          AS post_count,
      (SELECT t.id    FROM threads t WHERE t.forum_id = f.id
        ORDER BY t.last_post_at DESC LIMIT 1)                             AS last_thread_id,
      (SELECT t.title FROM threads t WHERE t.forum_id = f.id
        ORDER BY t.last_post_at DESC LIMIT 1)                             AS last_thread_title,
      (SELECT t.last_post_at FROM threads t WHERE t.forum_id = f.id
        ORDER BY t.last_post_at DESC LIMIT 1)                             AS last_post_at
    FROM forums f
    WHERE f.category_id = ?
    ORDER BY f.sort_order, f.name
  `);

  for (const c of categories) c.forums = forumsStmt.all(c.id);

  const stats = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM users)   AS users,
      (SELECT COUNT(*) FROM threads) AS threads,
      (SELECT COUNT(*) FROM posts)   AS posts
  `).get();
  const newest = db.prepare('SELECT username FROM users ORDER BY id DESC LIMIT 1').get();

  res.render('index', { title: 'Home', categories, stats, newest });
});

// Forum (list of threads)
router.get('/f/:slug', (req, res) => {
  const forum = db.prepare('SELECT * FROM forums WHERE slug = ?').get(req.params.slug);
  if (!forum) return res.status(404).render('error', { title: 'Not found', message: 'Forum not found.' });

  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(forum.category_id);

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = 25;
  const offset = (page - 1) * perPage;

  const threads = db.prepare(`
    SELECT t.*, u.username AS author_username,
      (SELECT COUNT(*) FROM posts p WHERE p.thread_id = t.id) AS post_count,
      (SELECT u2.username FROM posts p2 JOIN users u2 ON u2.id = p2.user_id
        WHERE p2.thread_id = t.id ORDER BY p2.created_at DESC LIMIT 1) AS last_poster
    FROM threads t
    JOIN users u ON u.id = t.user_id
    WHERE t.forum_id = ?
    ORDER BY t.is_pinned DESC, t.last_post_at DESC
    LIMIT ? OFFSET ?
  `).all(forum.id, perPage, offset);

  const total = db.prepare('SELECT COUNT(*) AS c FROM threads WHERE forum_id = ?').get(forum.id).c;
  const totalPages = Math.max(1, Math.ceil(total / perPage));

  res.render('forum', { title: forum.name, forum, category, threads, page, totalPages });
});

// New thread
router.get('/f/:slug/new', requireLogin, (req, res) => {
  const forum = db.prepare('SELECT * FROM forums WHERE slug = ?').get(req.params.slug);
  if (!forum) return res.status(404).render('error', { title: 'Not found', message: 'Forum not found.' });
  res.render('new-thread', { title: `New thread in ${forum.name}`, forum, error: null, values: {} });
});

router.post('/f/:slug/new', requireLogin, (req, res) => {
  const forum = db.prepare('SELECT * FROM forums WHERE slug = ?').get(req.params.slug);
  if (!forum) return res.status(404).render('error', { title: 'Not found', message: 'Forum not found.' });

  const title = (req.body.title || '').trim();
  const body  = (req.body.body  || '').trim();

  if (title.length < 4 || title.length > 200 || body.length < 1 || body.length > 20000) {
    return res.status(400).render('new-thread', {
      title: `New thread in ${forum.name}`,
      forum,
      error: 'Title must be 4-200 chars and body must be 1-20000 chars.',
      values: { title, body },
    });
  }

  const tx = db.transaction(() => {
    const t = db.prepare('INSERT INTO threads (forum_id, user_id, title) VALUES (?, ?, ?)')
      .run(forum.id, req.session.user.id, title);
    db.prepare('INSERT INTO posts (thread_id, user_id, body) VALUES (?, ?, ?)')
      .run(t.lastInsertRowid, req.session.user.id, body);
    return t.lastInsertRowid;
  });

  const tid = tx();
  res.redirect(`/t/${tid}`);
});

module.exports = router;
