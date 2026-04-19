const express = require('express');
const router  = express.Router();
const { query } = require('../db');

// تسجيل زيارة جديدة
router.post('/', async (req, res) => {
  try {
    const ip = (req.headers['x-forwarded-for']||'').split(',')[0].trim() || req.ip || 'unknown';
    await query('INSERT INTO visits (visited_at, ip) VALUES (NOW(), $1)', [ip]);
    const existing = await query(
      `SELECT id FROM unique_visitors WHERE ip = $1 AND visited_date = CURRENT_DATE`, [ip]
    );
    if (existing.rows.length === 0) {
      await query(`INSERT INTO unique_visitors (ip, visited_date) VALUES ($1, CURRENT_DATE)`, [ip]);
    }
    res.json({ ok: true });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

// جلب عدد الزيارات
router.get('/count', async (req, res) => {
  try {
    const pv = await query('SELECT COUNT(*) as total FROM visits');
    const uv = await query('SELECT COUNT(DISTINCT ip) as total FROM unique_visitors');
    res.json({
      pageViews: parseInt(pv.rows[0].total),
      uniqueVisitors: parseInt(uv.rows[0].total)
    });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
