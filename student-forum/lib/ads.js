const db = require('../db');

const stmt = db.prepare('SELECT html FROM ads WHERE slot = ? AND is_active = 1 ORDER BY RANDOM() LIMIT 1');

function pickAd(slot) {
  const row = stmt.get(slot);
  return row ? row.html : '';
}

module.exports = { pickAd };
