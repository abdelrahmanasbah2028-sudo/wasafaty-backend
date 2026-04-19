// routes/messages.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { query } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/messages/:userId - جلب المحادثة
router.get('/:userId', requireAuth, async (req, res) => {
  try {
    const result = await query(`
      SELECT m.id, m.from_id, m.to_id, m.text, m.created_at,
             u.name AS from_name, u.avatar AS from_avatar
      FROM messages m
      JOIN users u ON u.id = m.from_id
      WHERE (m.from_id=$1 AND m.to_id=$2)
         OR (m.from_id=$2 AND m.to_id=$1)
      ORDER BY m.created_at ASC`,
      [req.user.id, req.params.userId]);
    res.json(result.rows);
  } catch (err) {
    console.error('Messages GET error:', err);
    res.status(500).json({ error: 'حصل خطأ' });
  }
});

// POST /api/messages/:userId - إرسال رسالة
router.post('/:userId', requireAuth, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ error: 'اكتب رسالتك' });
    if (req.params.userId === req.user.id) return res.status(400).json({ error: 'مش تقدر ترسل لنفسك' });

    // تحقق إن المستخدم المرسل إليه موجود
    const toUser = await query('SELECT id FROM users WHERE id=$1', [req.params.userId]);
    if (!toUser.rows[0]) return res.status(404).json({ error: 'المستخدم مش موجود' });

    const id = uuidv4();
    await query(
      'INSERT INTO messages (id, from_id, to_id, text) VALUES ($1, $2, $3, $4)',
      [id, req.user.id, req.params.userId, text.trim()]
    );

    // رجّع الرسالة مع بيانات المرسل
    const msg = await query(`
      SELECT m.*, u.name AS from_name, u.avatar AS from_avatar
      FROM messages m JOIN users u ON u.id=m.from_id
      WHERE m.id=$1`, [id]);

    res.status(201).json({ message: 'تم الإرسال', data: msg.rows[0] });
  } catch (err) {
    console.error('Messages POST error:', err);
    res.status(500).json({ error: 'حصل خطأ' });
  }
});

module.exports = router;
