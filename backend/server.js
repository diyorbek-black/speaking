import express from 'express';
import pg from 'pg';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { Pool } = pg;

const app = express();
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", 'https://telegram.org'],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        mediaSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", 'https://telegram.org', 'https://speaking-ol7l.onrender.com'],
        frameAncestors: ["'self'", 'https://web.telegram.org', 'https://*.telegram.org'],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('supabase.co')
    ? { rejectUnauthorized: false }
    : undefined,
});

const upload = multer({ dest: 'uploads/' });
fs.mkdirSync('uploads', { recursive: true });

function verifyInitData(initData) {
  try {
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

async function auth(req, res, next) {
  const initData = req.headers['x-telegram-init-data'];
  if (!initData || !verifyInitData(initData)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const url = new URL('https://example.com?' + initData);
  const user = JSON.parse(url.searchParams.get('user') || '{}');
  req.telegramUser = user;
  next();
}

app.post('/api/auth/me', auth, async (req, res) => {
  const { id: telegramId, username, first_name, language_code } = req.telegramUser;
  const lang = (language_code || 'uz').startsWith('uz') ? 'uz' : 'en';

  let result = await pool.query('SELECT * FROM users WHERE telegram_id = $1', [telegramId]);
  if (result.rows.length === 0) {
    result = await pool.query(
      `INSERT INTO users (telegram_id, username, first_name, language) VALUES ($1,$2,$3,$4) RETURNING *`,
      [telegramId, username, first_name, lang]
    );
  }
  res.json(result.rows[0]);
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
  const userResult = await pool.query('SELECT id FROM users WHERE telegram_id = $1', [req.telegramUser.id]);
  const userId = userResult.rows[0].id;
  const result = await pool.query(
    'INSERT INTO test_sessions (user_id, exam_type, mode) VALUES ($1,$2,$3) RETURNING *',
    [userId, exam_type, mode]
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
  const userResult = await pool.query('SELECT id FROM users WHERE telegram_id = $1', [req.telegramUser.id]);
  const userId = userResult.rows[0].id;
  const result = await pool.query(
    `SELECT r.*, a.part, a.score, q.question_text, q.exam_type, s.created_at as session_date
     FROM recordings r
     JOIN answers a ON r.answer_id = a.id
     JOIN test_sessions s ON a.session_id = s.id
     JOIN questions q ON a.question_id = q.id
     WHERE s.user_id = $1
     ORDER BY r.uploaded_at DESC`,
    [userId]
  );
  res.json(result.rows);
});

app.delete('/api/recordings/:id', auth, async (req, res) => {
  const userResult = await pool.query('SELECT id FROM users WHERE telegram_id = $1', [req.telegramUser.id]);
  const userId = userResult.rows[0].id;
  await pool.query(
    `DELETE FROM recordings WHERE id = $1 AND answer_id IN (SELECT a.id FROM answers a JOIN test_sessions s ON a.session_id = s.id WHERE s.user_id = $2)`,
    [req.params.id, userId]
  );
  res.json({ ok: true });
});

app.use('/uploads', express.static('uploads'));
app.use(express.static(path.join(__dirname, '../frontend')));

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.post('/webhook', express.json(), async (req, res) => {
  res.sendStatus(200);
});

app.listen(PORT, () => console.log(`SpeakUp backend on :${PORT}`));
