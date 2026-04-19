// routes/users.js
const express = require('express');
const bcrypt  = require('bcrypt');
const { query } = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/users/:id - الصفحة الشخصية العامة
router.get('/:id', async (req, res) => {
  try {
    const result = await query(`
      SELECT u.id, u.name, u.country, u.avatar,
             (SELECT COUNT(*) FROM recipes WHERE author_id=u.id) AS recipe_count,
             (SELECT COALESCE(SUM(likes),0) FROM recipes WHERE author_id=u.id) AS total_likes
      FROM users u WHERE u.id=$1`, [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'مستخدم غير موجود' });
    res.json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: 'حصل خطأ' }); }
});

// PUT /api/users/me - تعديل بياناتي
router.put('/me', requireAuth, async (req, res) => {
  try {
    const { name, country, phone, avatar } = req.body;
    if (!name) return res.status(400).json({ error: 'الاسم مطلوب' });
    await query(
      'UPDATE users SET name=$1,country=$2,phone=$3,avatar=$4 WHERE id=$5',
      [name.trim(), country||'', phone||'', avatar||null, req.user.id]
    );
    res.json({ message: 'تم تحديث البيانات' });
  } catch (err) { res.status(500).json({ error: 'حصل خطأ' }); }
});

// PUT /api/users/me/password - تغيير كلمة السر
router.put('/me/password', requireAuth, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    if (!oldPassword || !newPassword)
      return res.status(400).json({ error: 'ادخل كلمة السر القديمة والجديدة' });
    if (newPassword.length < 6)
      return res.status(400).json({ error: 'كلمة السر لازم تكون 6 حروف على الأقل' });

    const result = await query('SELECT password FROM users WHERE id=$1', [req.user.id]);
    const ok = await bcrypt.compare(oldPassword, result.rows[0].password);
    if (!ok) return res.status(400).json({ error: 'كلمة السر القديمة غلط' });

    const hashed = await bcrypt.hash(newPassword, 12);
    await query('UPDATE users SET password=$1 WHERE id=$2', [hashed, req.user.id]);
    res.json({ message: 'تم تغيير كلمة السر' });
  } catch (err) { res.status(500).json({ error: 'حصل خطأ' }); }
});

// GET /api/users - كل المستخدمين (أدمن فقط)
router.get('/', requireAdmin, async (req, res) => {
  try {
    const result = await query(`
      SELECT id,name,email,country,phone,created_at,
             (SELECT COUNT(*) FROM recipes WHERE author_id=users.id) AS recipe_count
      FROM users ORDER BY created_at DESC`);
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: 'حصل خطأ' }); }
});

// DELETE /api/users/:id (أدمن فقط)
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const result = await query('SELECT id FROM users WHERE id=$1', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'مستخدم مش موجود' });
    await query('DELETE FROM users WHERE id=$1', [req.params.id]);
    res.json({ message: 'تم حذف الحساب وكل بياناته' });
  } catch (err) { res.status(500).json({ error: 'حصل خطأ' }); }
});

module.exports = router;
