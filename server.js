require('dotenv').config();
const express   = require('express');
const helmet    = require('helmet');
const cors      = require('cors');
const rateLimit = require('express-rate-limit');
const path      = require('path');
const { initDb } = require('./db');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: process.env.NODE_ENV === 'production' ? process.env.ALLOWED_ORIGIN : '*',
  methods: ['GET','POST','PUT','DELETE'],
  allowedHeaders: ['Content-Type','Authorization'],
  credentials: true
}));

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 200,
  message: { error: 'كتير أوي! انتظر شوية' }
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 10,
  message: { error: 'كتير محاولات! انتظر 15 دقيقة' },
  skipSuccessfulRequests: true
});

app.use(globalLimiter);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth',     authLimiter, require('./routes/auth'));
app.use('/api/users',                 require('./routes/users'));
app.use('/api/recipes',               require('./routes/recipes'));
app.use('/api/messages',              require('./routes/messages'));
app.use('/api/visits',                require('./routes/visits'));

app.get('/api/health', (req, res) => res.json({ status: 'ok', db: 'PostgreSQL' }));

app.use((req, res) => res.status(404).json({ error: 'المسار ده مش موجود' }));
app.use((err, req, res, next) => {
  console.error(err);
  if (process.env.NODE_ENV === 'production')
    return res.status(500).json({ error: 'حصل خطأ في السيرفر' });
  res.status(err.status || 500).json({ error: err.message });
});

const PORT = process.env.PORT || 3000;

initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`\n✅ السيرفر شغال على http://localhost:${PORT}`);
    console.log(`🔒 الوضع: ${process.env.NODE_ENV}`);
    console.log(`🐘 قاعدة البيانات: PostgreSQL\n`);
  });
}).catch(err => {
  console.error('❌ فشل الاتصال بقاعدة البيانات:', err.message);
  process.exit(1);
});
