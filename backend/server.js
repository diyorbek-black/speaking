import express from 'express';
import pg from 'pg';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { Pool } = pg;

const app = express();
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://telegram.org',
          'https://accounts.google.com',
        ],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com'],
        frameSrc: ["'self'", 'https://accounts.google.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        mediaSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: [
          "'self'",
          'https://telegram.org',
          'https://accounts.google.com',
          'https://speaking-ol7l.onrender.com',
        ],
        frameAncestors: [
          "'self'",
          'https://web.telegram.org',
          'https://*.telegram.org',
        ],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const JWT_SECRET = process.env.JWT_SECRET || 'speakup_change_me_secret_2026';

const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('supabase.co')
    ? { rejectUnauthorized: false }
    : undefined,
});

const upload = multer({ dest: 'uploads/' });
fs.mkdirSync('uploads', { recursive: true });

// Telegram initData tekshirish
function verifyInitData(initData) {
  try {
    if (!BOT_TOKEN) return false;
    const url = new URL('https://example.com?' + initData);
    const hash = url.searchParams.get('hash');
    url.searchParams.delete('hash');

    const dataCheckString = Array.from(url.searchParams.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const computed = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    return computed === hash;
  } catch (e) {
    return false;
  }
}

// Universal auth: Telegram initData YOKI Google JWT
async function auth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      const decoded = jwt.verify(token, JWT_SECRET);
      const r = await pool.query('SELECT * FROM users WHERE id = $1', [decoded.uid]);
      if (r.rows.length === 0) return res.status(401).json({ error: 'User not found' });
      req.appUser = r.rows[0];
      return next();
    }

    const initData = req.headers['x-telegram-init-data'];
    if (initData && verifyInitData(initData)) {
      const url = new URL('https://example.com?' + initData);
      const tgUser = JSON.parse(url.searchParams.get('user') || '{}');
      let r = await pool.query('SELECT * FROM users WHERE telegram_id = $1', [tgUser.id]);
      if (r.rows.length === 0) {
        const lang = (tgUser.language_code || 'uz').startsWith('uz') ? 'uz' : 'en';
        r = await pool.query(
          `INSERT INTO users (telegram_id, username, first_name, language)
           VALUES ($1, $2, $3, $4) RETURNING *`,
          [tgUser.id, tgUser.username || null, tgUser.first_name || '', lang]
        );
      }
      req.appUser = r.rows[0];
      return next();
    }

    return res.status(401).json({ error: 'Unauthorized' });
  } catch (e) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
}

// Frontend'ga Google Client ID ni berish
app.get('/api/config', (req, res) => {
  res.json({ googleClientId: GOOGLE_CLIENT_ID });
});

// Google orqali kirish
app.post('/api/auth/google', async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential || !GOOGLE_CLIENT_ID) {
      return res.status(400).json({ error: 'Google auth is not configured' });
    }
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    const googleSub = payload.sub;
    const email = payload.email || '';

    let r = await pool.query('SELECT * FROM users WHERE google_sub = $1', [googleSub]);
    if (r.rows.length === 0) {
      r = await pool.query(
        `INSERT INTO users (google_sub, email, first_name, language)
         VALUES ($1, $2, '', 'en') RETURNING *`,
        [googleSub, email]
      );
    }
    const user = r.rows[0];
    const token = jwt.sign({ uid: user.id, googleSub }, JWT_SECRET, { expiresIn: '30d' });
    res.json({ token, user });
  } catch (e) {
    res.status(401).json({ error: 'Invalid Google token' });
  }
});

// Foydalanuvchi ma'lumotini olish
app.post('/api/auth/me', auth, async (req, res) => {
  res.json(req.appUser);
});

// Ismni yangilash (Google yoki Telegram'dan keyin)
app.patch('/api/auth/profile', auth, async (req, res) => {
  try {
    const displayName = String(req.body.display_name || '').trim().slice(0, 60);
    if (!displayName) return res.status(400).json({ error: 'Name required' });
    const r = await pool.query(
      'UPDATE users SET first_name = $1 WHERE id = $2 RETURNING *',
      [displayName, req.appUser.id]
    );
    res.json(r.rows[0]);
  } catch (e) {
    res.status(500).json({ error: 'Database error' });
  }
});

app.get('/api/questions', auth, async (req, res) => {
  const { exam_type = 'ielts', part } = req.query;
  let q = 'SELECT * FROM questions WHERE exam_type = $1';
  const params = [exam_type];
  if (part) { q += ' AND part = $2'; params.push(part); }
  q += ' ORDER BY id';
  const result = await pool.query(q, params);
  res.json(result.rows);
});

app.post('/api/sessions', auth, async (req, res) => {
  const { exam_type, mode } = req.body;
  const result = await pool.query(
    'INSERT INTO test_sessions (user_id, exam_type, mode) VALUES ($1,$2,$3) RETURNING *',
    [req.appUser.id, exam_type, mode]
  );
  res.json(result.rows[0]);
});

app.post('/api/answers', auth, async (req, res) => {
  const { session_id, question_id, part, answer_index, duration_seconds, word_count } = req.body;
  const result = await pool.query(
    `INSERT INTO answers (session_id, question_id, part, answer_index, duration_seconds, word_count)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [session_id, question_id, part, answer_index, duration_seconds, word_count]
  );
  res.json(result.rows[0]);
});

app.post('/api/recordings', auth, upload.single('audio'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No audio file' });
  const { answer_id } = req.body;
  const result = await pool.query(
    `INSERT INTO recordings (answer_id, file_url, file_name, mime_type, size_bytes, duration_seconds)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [answer_id, `/uploads/${req.file.filename}`, req.file.originalname, req.file.mimetype, req.file.size, 0]
  );
  res.json(result.rows[0]);
});

app.get('/api/recordings', auth, async (req, res) => {
  const result = await pool.query(
    `SELECT r.*, a.part, a.score, q.question_text, q.exam_type, s.created_at as session_date
     FROM recordings r
     JOIN answers a ON r.answer_id = a.id
     JOIN test_sessions s ON a.session_id = s.id
     JOIN questions q ON a.question_id = q.id
     WHERE s.user_id = $1
     ORDER BY r.uploaded_at DESC`,
    [req.appUser.id]
  );
  res.json(result.rows);
});

app.delete('/api/recordings/:id', auth, async (req, res) => {
  await pool.query(
    `DELETE FROM recordings WHERE id = $1 AND answer_id IN (SELECT a.id FROM answers a JOIN test_sessions s ON a.session_id = s.id WHERE s.user_id = $2)`,
    [req.params.id, req.appUser.id]
  );
  res.json({ ok: true });
});

app.use('/uploads', express.static('uploads'));
app.use(express.static(path.join(__dirname, '../frontend')));

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.post('/webhook', express.json(), async (req, res) => {
  res.sendStatus(200);
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.listen(PORT, () => console.log(`SpeakUp backend on :${PORT}`));
