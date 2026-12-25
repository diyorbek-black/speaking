import express from 'express';
import multer from 'multer';
import pg from 'pg';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { evaluate } from './ai.js';
import { finalize } from './scoring.js';
import { adminRoutes, botRoutes, isAdmin, status } from './admin.js';
import { normLang, t, formatDateTime } from './i18n.js';

const front = path.join(path.dirname(fileURLToPath(import.meta.url)), '../frontend');
const { BOT_TOKEN = '', DATABASE_URL = '', PORT = 3000 } = process.env;
const LIMIT = Number(process.env.DAILY_LIMIT || 20);
const pool = new pg.Pool({ connectionString: DATABASE_URL, ssl: DATABASE_URL.includes('supabase') ? { rejectUnauthorized: false } : undefined });
const q = async (sql, p) => (await pool.query(sql, p)).rows;

await q(`CREATE TABLE IF NOT EXISTS sp_users (tg_id BIGINT PRIMARY KEY, username TEXT, name TEXT, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS sp_answers (id SERIAL PRIMARY KEY, tg_id BIGINT REFERENCES sp_users(tg_id) ON DELETE CASCADE,
 exam TEXT, part TEXT, question TEXT, seconds INT, words INT, score NUMERIC, transcript TEXT, detail JSONB,
 audio BYTEA, mime TEXT, hidden BOOLEAN DEFAULT false, created_at TIMESTAMPTZ DEFAULT now());
ALTER TABLE sp_users ADD COLUMN IF NOT EXISTS first_name TEXT, ADD COLUMN IF NOT EXISTS status TEXT, ADD COLUMN IF NOT EXISTS until TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS reason TEXT, ADD COLUMN IF NOT EXISTS lang TEXT DEFAULT 'en';
ALTER TABLE sp_users ENABLE ROW LEVEL SECURITY; ALTER TABLE sp_answers ENABLE ROW LEVEL SECURITY;`);

function telegramUser(initData) {
  const p = new URLSearchParams(initData);
  const hash = p.get('hash') || '';
  p.delete('hash');
  const data = [...p].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const good = crypto.createHmac('sha256', secret).update(data).digest('hex');
  if (!BOT_TOKEN || hash.length !== good.length || !crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(good))) return null;
  if (Date.now() / 1000 - Number(p.get('auth_date')) > 86400) return null;
  return JSON.parse(p.get('user') || 'null');
}

const app = express();
app.use(express.json());
const reqLang = req => normLang(req.get('x-lang') || req.user?.lang);
const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: t(reqLang(req), 'err.server') }); });
const guard = (req, res, next) => wrap(async () => {
  const u = telegramUser(req.get('x-telegram-init-data') || '');
  if (!u) return res.status(401).json({ error: t(req.get('x-lang'), 'err.openBot') });
  [req.user] = await q('INSERT INTO sp_users (tg_id, username, first_name) VALUES ($1,$2,$3) ON CONFLICT (tg_id) DO UPDATE SET username=$2, first_name=$3 RETURNING *', [u.id, u.username || null, u.first_name || null]);
  const st = status(req.user);
  if (!isAdmin(u.id) && (st === 'banned' || st === 'blocked')) {
    const lang = normLang(req.user.lang || req.get('x-lang'));
    const key = st === 'banned' ? 'guard.banned' : req.user.until ? 'guard.blockedUntil' : 'guard.blocked';
    return res.status(403).json({ error: t(lang, key, { reason: req.user.reason || '', until: formatDateTime(req.user.until, lang) }) });
  }
  next();
})(req, res);
const used = async id => (await q(`SELECT count(*)::int n FROM sp_answers WHERE tg_id=$1 AND created_at > now() - interval '24 hours'`, [id]))[0].n;
// Ism har doim Telegram profilidan olinadi (first_name -> username -> zaxira)
const me = async u => {
  const free = status(u) === 'free';
  return { name: u.first_name || u.username || 'User', username: u.username, id: String(u.tg_id), admin: isAdmin(u.tg_id),
    free: free ? u.reason : null, freeUntil: free && u.until ? u.until : null, left: Math.max(0, LIMIT - await used(u.tg_id)), lang: normLang(u.lang) };
};

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get('/api/me', guard, wrap(async (req, res) => res.json(await me(req.user))));
app.post('/api/lang', guard, wrap(async (req, res) => {
  const lang = normLang(req.body?.lang);
  await q('UPDATE sp_users SET lang=$1 WHERE tg_id=$2', [lang, req.user.tg_id]);
  res.json({ ok: true, lang });
}));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 4e6 } });
const busy = new Set();
app.post('/api/answers', guard, upload.single('audio'), wrap(async (req, res) => {
  const { exam, part, question } = req.body;
  const seconds = Number(req.body.seconds), duration = Math.min(Number(req.body.duration) || 0, seconds);
  if (!req.file || !['ielts', 'multilevel'].includes(exam) || ![30, 45, 60, 120].includes(seconds)) return res.status(400).json({ error: t(reqLang(req), 'err.recording') });
  const id = req.user.tg_id;
  if (busy.has(id)) return res.status(429).json({ error: t(reqLang(req), 'err.busy') });
  busy.add(id);
  try {
    if (status(req.user) !== 'free' && !isAdmin(id) && await used(id) >= LIMIT) return res.status(429).json({ error: t(reqLang(req), 'err.limit') });
    const raw = await evaluate(req.file.buffer, req.file.mimetype, { exam, part, question: String(question).slice(0, 700), seconds, duration, lang: normLang(req.user.lang) });
    const r = finalize(raw, { exam, seconds });
    r.detail.source = raw.source;
    const [row] = await q(`INSERT INTO sp_answers (tg_id,exam,part,question,seconds,words,score,transcript,detail,audio,mime)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id,exam,part,question,seconds,words,score,transcript,detail,created_at`,
      [id, exam, part, question, duration, r.words, r.score, raw.transcript || '', r.detail, req.file.buffer, req.file.mimetype]);
    res.json(row);
  } finally { busy.delete(id); }
}));
app.get('/api/answers', guard, wrap(async (req, res) => res.json(await q(`SELECT id,exam,part,question,seconds,words,score,transcript,detail,created_at,audio IS NOT NULL AS has_audio
  FROM sp_answers WHERE tg_id=$1 ORDER BY id DESC LIMIT 100`, [req.user.tg_id]))));
app.get('/api/answers/:id/audio', guard, wrap(async (req, res) => {
  const [r] = await q('SELECT audio,mime FROM sp_answers WHERE id=$1 AND tg_id=$2', [Number(req.params.id) || 0, req.user.tg_id]);
  if (!r?.audio) return res.sendStatus(404);
  res.type(r.mime).send(r.audio);
}));
app.delete('/api/answers/:id/audio', guard, wrap(async (req, res) => {
  await q('UPDATE sp_answers SET audio=NULL WHERE id=$1 AND tg_id=$2', [Number(req.params.id) || 0, req.user.tg_id]);
  res.json({ ok: true });
}));
adminRoutes(app, q, guard, wrap);
await botRoutes(app, q, wrap);
app.use(express.static(front));
app.listen(PORT, () => console.log('SpeakUp :' + PORT));
