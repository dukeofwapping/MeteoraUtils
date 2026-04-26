/* Seed default forum categories, forums, and a couple of demo threads. */
const db = require('../db');
const bcrypt = require('bcryptjs');

const categories = [
  {
    slug: 'university',
    name: 'University & Higher Education',
    description: 'Applications, student life, courses, accommodation, and life after uni.',
    forums: [
      { slug: 'uni-applications', name: 'UCAS & Applications', description: 'Personal statements, deadlines, offers, clearing.' },
      { slug: 'uni-life',         name: 'Student Life',        description: 'Halls, societies, nights out, money tips.' },
      { slug: 'uni-courses',      name: 'Courses & Degrees',   description: 'Pick a degree, switch courses, postgrad.' },
      { slug: 'oxbridge',         name: 'Oxbridge',            description: 'Applying to Oxford and Cambridge.' },
    ],
  },
  {
    slug: 'study-help',
    name: 'Study Help',
    description: 'Subject-specific revision and homework help.',
    forums: [
      { slug: 'a-levels',  name: 'A-levels',  description: 'Revision threads, exam discussion, results day.' },
      { slug: 'gcses',     name: 'GCSEs',     description: 'Revision threads, exam discussion, results day.' },
      { slug: 'maths',     name: 'Maths & Further Maths', description: 'Worked solutions, past papers, problem sets.' },
      { slug: 'sciences',  name: 'Sciences',  description: 'Biology, Chemistry, Physics — all levels.' },
      { slug: 'languages', name: 'Languages', description: 'English, MFL, classics.' },
    ],
  },
  {
    slug: 'careers',
    name: 'Careers & Jobs',
    description: 'Internships, grad schemes, apprenticeships, CVs.',
    forums: [
      { slug: 'grad-schemes',   name: 'Graduate Schemes',  description: 'Spring weeks, summer internships, grad roles.' },
      { slug: 'apprenticeships', name: 'Apprenticeships',  description: 'Degree apprenticeships and school leaver schemes.' },
      { slug: 'cv-interviews',  name: 'CV & Interviews',   description: 'Tips, mock interviews, application reviews.' },
    ],
  },
  {
    slug: 'life',
    name: 'Life & Relationships',
    description: 'Health, relationships, hobbies, and everything else.',
    forums: [
      { slug: 'chat',          name: 'Chat',           description: 'General chat, off-topic, fun.' },
      { slug: 'relationships', name: 'Relationships',  description: 'Friends, family, dating.' },
      { slug: 'health',        name: 'Health & Wellbeing', description: 'Mental health, fitness, self-care.' },
      { slug: 'money',         name: 'Money & Finance', description: 'Student finance, side hustles, budgeting.' },
    ],
  },
  {
    slug: 'meta',
    name: 'Site',
    description: 'About this community.',
    forums: [
      { slug: 'announcements', name: 'Announcements', description: 'News from the team.' },
      { slug: 'feedback',      name: 'Site Feedback', description: 'Suggestions, bug reports, feature requests.' },
    ],
  },
];

const insertCategory = db.prepare('INSERT INTO categories (slug, name, description, sort_order) VALUES (?, ?, ?, ?)');
const insertForum    = db.prepare('INSERT INTO forums (category_id, slug, name, description, sort_order) VALUES (?, ?, ?, ?, ?)');
const insertThread   = db.prepare('INSERT INTO threads (forum_id, user_id, title) VALUES (?, ?, ?)');
const insertPost     = db.prepare('INSERT INTO posts (thread_id, user_id, body) VALUES (?, ?, ?)');
const insertUser     = db.prepare('INSERT INTO users (username, email, password_hash, role, bio) VALUES (?, ?, ?, ?, ?)');
const insertAd       = db.prepare('INSERT INTO ads (slot, name, html, is_active) VALUES (?, ?, ?, ?)');

const tx = db.transaction(() => {
  if (db.prepare('SELECT COUNT(*) AS c FROM categories').get().c > 0) {
    console.log('Seed already applied — skipping. (Run `npm run reset` to wipe.)');
    return;
  }

  // Categories + forums
  let catSort = 0;
  for (const cat of categories) {
    const catRes = insertCategory.run(cat.slug, cat.name, cat.description, catSort++);
    let forumSort = 0;
    for (const f of cat.forums) {
      insertForum.run(catRes.lastInsertRowid, f.slug, f.name, f.description, forumSort++);
    }
  }

  // Demo accounts
  const adminHash  = bcrypt.hashSync('admin1234', 10);
  const memberHash = bcrypt.hashSync('member123', 10);
  const adminId  = insertUser.run('admin',     'admin@example.com',     adminHash,  'admin',  'Site administrator.').lastInsertRowid;
  const sallyId  = insertUser.run('sally_h',   'sally@example.com',     memberHash, 'member', 'A-level student, hoping to study medicine.').lastInsertRowid;
  const tomId    = insertUser.run('tom_codes', 'tom@example.com',       memberHash, 'member', 'CS undergrad. Loves rugby and bad jokes.').lastInsertRowid;

  // Pick a few forum ids by slug
  const forumIdBySlug = (slug) => db.prepare('SELECT id FROM forums WHERE slug = ?').get(slug).id;

  const seedThreads = [
    { forum: 'announcements', user: adminId, title: 'Welcome to the forum!', body: 'This is your community. Be kind, stay on-topic, and have fun.' },
    { forum: 'a-levels',      user: sallyId, title: 'Biology Paper 2 — what topics did you focus on?', body: 'I focused on genetics and ecology — anyone else? How did you find the synoptic questions?' },
    { forum: 'uni-applications', user: sallyId, title: 'Personal statement opening — be honest, is this any good?', body: '"From the moment I held a stethoscope at age twelve..." — be ruthless.' },
    { forum: 'grad-schemes',  user: tomId,   title: 'Spring weeks 2026 — application megathread', body: 'Drop your applications, OAs, and AC experiences here.' },
    { forum: 'chat',          user: tomId,   title: 'What are you watching this weekend?', body: 'I\'m halfway through a rewatch of Better Call Saul. Recommendations welcome.' },
    { forum: 'oxbridge',      user: sallyId, title: 'Cambridge Medicine interview — what worked for you?', body: 'I\'ve got my interview next month. Any tips on the science problem-solving side?' },
  ];

  for (const t of seedThreads) {
    const tid = insertThread.run(forumIdBySlug(t.forum), t.user, t.title).lastInsertRowid;
    insertPost.run(tid, t.user, t.body);
  }

  // A handful of placeholder ads so slots aren't empty out of the box
  const placeholderAd = (label) => `
    <div style="display:flex;align-items:center;justify-content:center;height:100%;background:repeating-linear-gradient(45deg,#fafafa,#fafafa 10px,#f1f1f1 10px,#f1f1f1 20px);color:#888;font:600 13px system-ui;border:1px dashed #ccc;border-radius:6px;">
      ${label}
    </div>`;
  insertAd.run('header',  'Default header banner',  placeholderAd('Your ad here — 728x90 / responsive'),  1);
  insertAd.run('sidebar', 'Default sidebar',         placeholderAd('Sidebar 300x250'),                     1);
  insertAd.run('in-thread', 'Default in-thread',     placeholderAd('In-thread native ad'),                 1);

  console.log('Seed complete.');
  console.log('  Admin login:  admin / admin1234');
  console.log('  Member login: sally_h / member123');
});

tx();
