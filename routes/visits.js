const express = require('express');
const router  = express.Router();
const { query } = require('../db');

// تسجيل زيارة جديدة
router.post('/', async (req, res) => {
  try {
    await query('INSERT INTO visits (visited_at) VALUES (NOW())');
    res.json({ ok: true });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

// جلب عدد الزيارات الكلي
router.get('/count', async (req, res) => {
  try {
    const result = await query('SELECT COUNT(*) as total FROM visits');
    res.json({ total: parseInt(result.rows[0].total) });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
