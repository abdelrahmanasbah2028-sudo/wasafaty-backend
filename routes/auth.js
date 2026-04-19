// routes/auth.js
const express = require('express');
const bcrypt  = require('bcrypt');
const jwt     = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { query } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { sendVerificationEmail, sendResetEmail } = require('../mailer');

const router = express.Router();

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, country, phone } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ error: 'الاسم والإيميل وكلمة السر مطلوبين' });
    if (email.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase())
      return res.status(400).json({ error: 'الإيميل ده محجوز' });

    const existing = await query('SELECT id FROM users WHERE email=$1', [email.toLowerCase().trim()]);
    if (existing.rows.length > 0)
      return res.status(400).json({ error: 'الإيميل ده موجود بالفعل' });

    const hashedPassword = await bcrypt.hash(password, 12);
    const id = uuidv4();
    const verifyToken = uuidv4();

    await query(
      'INSERT INTO users (id,name,email,password,country,phone,verify_token,is_verified) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [id, name.trim(), email.toLowerCase().trim(), hashedPassword, country||'', phone||'', verifyToken, 0]
    );

    // بعت إيميل التأكيد
    try {
      await sendVerificationEmail(email, name, verifyToken);
    } catch(emailErr) {
      console.error('Email error:', emailErr);
    }

    res.status(201).json({
      message: 'تم إنشاء الحساب! تحقق من إيميلك عشان تأكد حسابك',
      needsVerification: true
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'حصل خطأ في السيرفر' });
  }
});

// GET /api/auth/verify?token=xxx
router.get('/verify', async (req, res) => {
  try {
    const { token } = req.query;
    if (!token) return res.status(400).json({ error: 'التوكن مفقود' });

    const result = await query('SELECT * FROM users WHERE verify_token=$1', [token]);
    if (!result.rows[0]) return res.status(400).json({ error: 'رابط التأكيد غلط أو منتهي' });

    const user = result.rows[0];
    await query('UPDATE users SET is_verified=1, verify_token=NULL WHERE id=$1', [user.id]);

    const jwtToken = jwt.sign(
      { id: user.id, email: user.email, isAdmin: false },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    res.json({
      message: 'تم تأكيد إيميلك بنجاح! 🎉',
      token: jwtToken,
      user: { id: user.id, name: user.name, email: user.email, country: user.country, isAdmin: false }
    });
  } catch (err) {
    res.status(500).json({ error: 'حصل خطأ' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ error: 'ادخل الإيميل وكلمة السر' });

    // تحقق من الأدمن
    if (
      email.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase() &&
      password === process.env.ADMIN_PASSWORD
    ) {
      const token = jwt.sign(
        { id: 'admin', email: process.env.ADMIN_EMAIL, isAdmin: true },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN }
      );
      return res.json({
        message: 'أهلاً بالأدمن',
        token,
        user: { id: 'admin', name: 'الأدمن', email: process.env.ADMIN_EMAIL, isAdmin: true }
      });
    }

    const result = await query('SELECT * FROM users WHERE email=$1', [email.toLowerCase().trim()]);
    const user = result.rows[0];
    if (!user) return res.status(401).json({ error: 'الإيميل أو كلمة السر غلط' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ error: 'الإيميل أو كلمة السر غلط' });

    // تحقق من التأكيد
    if (!user.is_verified) {
      return res.status(403).json({
        error: 'لازم تأكد إيميلك الأول. تحقق من صندوق الوارد',
        needsVerification: true
      });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, isAdmin: false },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    res.json({
      message: 'أهلاً ' + user.name,
      token,
      user: { id: user.id, name: user.name, email: user.email, country: user.country, phone: user.phone, avatar: user.avatar, isAdmin: false }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'حصل خطأ في السيرفر' });
  }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'ادخل الإيميل' });

    const result = await query('SELECT * FROM users WHERE email=$1', [email.toLowerCase().trim()]);
    // دايماً نرجع نفس الرسالة عشان نحمي الخصوصية
    if (!result.rows[0]) {
      return res.json({ message: 'لو الإيميل موجود، هتلاقي رسالة في صندوق الوارد' });
    }

    const user = result.rows[0];
    const resetToken = uuidv4();
    const expiry = new Date(Date.now() + 60 * 60 * 1000); // ساعة واحدة

    await query('UPDATE users SET reset_token=$1, reset_token_exp=$2 WHERE id=$3',
      [resetToken, expiry, user.id]);

    await sendResetEmail(email, user.name, resetToken);

    res.json({ message: 'لو الإيميل موجود، هتلاقي رسالة في صندوق الوارد' });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'حصل خطأ في السيرفر' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) return res.status(400).json({ error: 'بيانات ناقصة' });
    if (newPassword.length < 6) return res.status(400).json({ error: 'كلمة السر لازم تكون 6 حروف على الأقل' });

    const result = await query(
      'SELECT * FROM users WHERE reset_token=$1 AND reset_token_exp > NOW()', [token]
    );
    if (!result.rows[0]) return res.status(400).json({ error: 'الرابط منتهي أو غلط' });

    const hashed = await bcrypt.hash(newPassword, 12);
    await query('UPDATE users SET password=$1, reset_token=NULL, reset_token_exp=NULL WHERE id=$2',
      [hashed, result.rows[0].id]);

    res.json({ message: 'تم تغيير كلمة السر بنجاح! سجل دخول دلوقتي' });
  } catch (err) {
    res.status(500).json({ error: 'حصل خطأ' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  const result = await query(
    'SELECT id,name,email,country,phone,avatar,created_at,is_admin FROM users WHERE id=$1',
    [req.user.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'مستخدم مش موجود' });
  const user = result.rows[0];
  user.isAdmin = user.is_admin === 1 || user.is_admin === true;
  res.json(user);
});

// POST /api/auth/resend-verification
router.post('/resend-verification', async (req, res) => {
  try {
    const { email } = req.body;
    const result = await query('SELECT * FROM users WHERE email=$1 AND is_verified=0', [email.toLowerCase()]);
    if (!result.rows[0]) return res.json({ message: 'تم الإرسال لو الإيميل موجود' });
    const user = result.rows[0];
    const verifyToken = uuidv4();
    await query('UPDATE users SET verify_token=$1 WHERE id=$2', [verifyToken, user.id]);
    await sendVerificationEmail(email, user.name, verifyToken);
    res.json({ message: 'تم إرسال رابط التأكيد على إيميلك' });
  } catch (err) {
    res.status(500).json({ error: 'حصل خطأ' });
  }
});

module.exports = router;
