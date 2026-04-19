// db.js - قاعدة البيانات PostgreSQL
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: false }
    : false
});

// دالة بسيطة لتنفيذ الاستعلامات
async function query(text, params) {
  const client = await pool.connect();
  try {
    const result = await client.query(text, params);
    return result;
  } finally {
    client.release();
  }
}

// إنشاء الجداول لو مش موجودة
async function initDb() {
  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id                TEXT PRIMARY KEY,
      name              TEXT NOT NULL,
      email             TEXT UNIQUE NOT NULL,
      password          TEXT NOT NULL,
      country           TEXT DEFAULT '',
      phone             TEXT DEFAULT '',
      avatar            TEXT DEFAULT NULL,
      is_admin          INTEGER DEFAULT 0,
      is_verified       INTEGER DEFAULT 0,
      verify_token      TEXT DEFAULT NULL,
      reset_token       TEXT DEFAULT NULL,
      reset_token_exp   TIMESTAMP DEFAULT NULL,
      created_at        TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS recipes (
      id          TEXT PRIMARY KEY,
      title       TEXT NOT NULL,
      author_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      emoji       TEXT DEFAULT '🍽',
      category    TEXT DEFAULT 'أخرى',
      cook_time   TEXT DEFAULT '30 دقيقة',
      bg_color    TEXT DEFAULT '#fff3ee',
      image       TEXT DEFAULT NULL,
      ingredients TEXT NOT NULL,
      steps       TEXT NOT NULL,
      likes       INTEGER DEFAULT 0,
      dislikes    INTEGER DEFAULT 0,
      rating      REAL DEFAULT 0,
      created_at  TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS comments (
      id          TEXT PRIMARY KEY,
      recipe_id   TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
      user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      stars       INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
      text        TEXT NOT NULL,
      photo       TEXT DEFAULT NULL,
      created_at  TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS likes (
      user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipe_id   TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
      type        TEXT NOT NULL CHECK(type IN ('like','dislike')),
      created_at  TIMESTAMP DEFAULT NOW(),
      PRIMARY KEY (user_id, recipe_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id          TEXT PRIMARY KEY,
      from_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      text        TEXT NOT NULL,
      created_at  TIMESTAMP DEFAULT NOW()
    );
  `);

  // جدول الزيارات
  await query(`
    CREATE TABLE IF NOT EXISTS visits (
      id         SERIAL PRIMARY KEY,
      visited_at TIMESTAMP DEFAULT NOW(),
      ip         TEXT
    );
  `);
  // إضافة عمود ip لو مش موجود
  await query(`ALTER TABLE visits ADD COLUMN IF NOT EXISTS ip TEXT;`);

  // جدول الزوار الفريدين
  await query(`
    CREATE TABLE IF NOT EXISTS unique_visitors (
      id           SERIAL PRIMARY KEY,
      ip           TEXT,
      visited_date DATE DEFAULT CURRENT_DATE
    );
  `);

  console.log('✅ قاعدة البيانات PostgreSQL جاهزة');

  // إضافة أعمدة جديدة لو مش موجودة (للتثبيتات القديمة)
  const alterCols = [
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified INTEGER DEFAULT 0",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS verify_token TEXT DEFAULT NULL",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token TEXT DEFAULT NULL",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_exp TIMESTAMP DEFAULT NULL"
  ];
  for (const sql of alterCols) {
    try { await query(sql); } catch(_) {}
  }

  // إضافة مستخدم الأدمن لو مش موجود
  const bcrypt = require('bcrypt');
  const adminEmail = process.env.ADMIN_EMAIL || 'myname@admin.com';
  const adminPass  = process.env.ADMIN_PASSWORD || '12345';
  const existing = await query('SELECT id FROM users WHERE id=$1', ['admin']);
  if (existing.rows.length === 0) {
    const hashed = await bcrypt.hash(adminPass, 10);
    await query(
      'INSERT INTO users (id,name,email,password,country,is_admin,is_verified) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING',
      ['admin', 'الأدمن', adminEmail, hashed, 'مصر', 1, 1]
    );
    console.log('✅ تم إنشاء حساب الأدمن في قاعدة البيانات');
  }
}

module.exports = { query, initDb };
