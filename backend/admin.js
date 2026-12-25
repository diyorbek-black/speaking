import crypto from 'crypto';
const { BOT_TOKEN = '', ADMIN_IDS = '', RENDER_EXTERNAL_URL: URL_ = '' } = process.env;
export const isAdmin = id => ADMIN_IDS.split(',').map(s => s.trim()).includes(String(id));
// muddati tugagan cheklov hisobga olinmaydi
export const status = u => u.status && (!u.until || new Date(u.until) > new Date()) ? u.status : null;

const tg = (method, body) => fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(e => ({ ok: false, description: e.message }));

export function adminRoutes(app, q, guard, wrap) {
  const only = (req, res, next) => isAdmin(req.user.tg_id) ? next() : res.sendStatus(403);
  app.get('/api/admin/users', guard, only, wrap(async (req, res) => {
    const s = `%${String(req.query.q || '').replace(/^@/, '')}%`;
    const rows = await q(`SELECT u.tg_id::text AS id, u.username, u.name, u.first_name, u.status, u.until, u.reason, count(a.id)::int AS answers
      FROM sp_users u LEFT JOIN sp_answers a USING (tg_id)
      WHERE concat_ws(' ', u.name, u.first_name, u.username, u.tg_id::text) ILIKE $1 GROUP BY u.tg_id ORDER BY u.created_at DESC LIMIT 200`, [s]);
    res.json(rows.map(u => ({ ...u, status: status(u) })));
  }));
  app.post('/api/admin/users/:id', guard, only, wrap(async (req, res) => {
    const id = String(req.params.id), { action } = req.body;
    const reason = String(req.body.reason || '').trim().slice(0, 300), hours = Math.min(Number(req.body.hours) || 0, 8760);
    const st = { ban: 'banned', block: 'blocked', free: 'free', clear: null }[action];
    if (st === undefined || !/^\d+$/.test(id)) return res.status(400).json({ error: 'Noto‘g‘ri so‘rov.' });
    if (st && !reason) return res.status(400).json({ error: 'Sababini yozing.' });
    if (action === 'block' && !hours) return res.status(400).json({ error: 'Muddatni tanlang.' });
    if (isAdmin(id) && (action === 'ban' || action === 'block')) return res.status(400).json({ error: 'Adminni cheklab bo‘lmaydi.' });
    const until = st && action !== 'ban' && hours ? new Date(Date.now() + hours * 3600e3) : null;
    const rows = await q('UPDATE sp_users SET status=$1, until=$2, reason=$3 WHERE tg_id=$4 RETURNING tg_id', [st, until, st ? reason : null, id]);
    if (!rows.length) return res.status(404).json({ error: 'Foydalanuvchi topilmadi.' });
    const when = until ? `\nMuddat: ${until.toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent' })} gacha` : '';
    const title = { banned: '⛔️ Siz botdan ban qilindingiz.', blocked: '⏳ Siz vaqtincha bloklandingiz.', free: '🎁 Sizga cheksiz bepul foydalanish berildi.' }[st] || '✅ Cheklovlar olib tashlandi.';
    const sent = await tg('sendMessage', { chat_id: id, text: title + (st ? `\nSabab: ${reason}` : '') + when });
    res.json({ ok: true, notified: !!sent.ok });
  }));
}

export async function botRoutes(app, q, wrap) {
  const secret = crypto.createHash('sha256').update('hook' + BOT_TOKEN).digest('hex');
  app.post('/webhook', wrap(async (req, res) => {
    if (req.get('x-telegram-bot-api-secret-token') !== secret) return res.sendStatus(401);
    const m = req.body.message;
    if (m?.chat?.type === 'private' && m.text?.startsWith('/start')) {
      const f = m.from, nick = f.first_name || f.username || 'there';
      await q(`INSERT INTO sp_users (tg_id, username, first_name) VALUES ($1,$2,$3)
        ON CONFLICT (tg_id) DO UPDATE SET username=$2, first_name=$3`, [f.id, f.username || null, f.first_name || null]);
      await tg('sendMessage', { chat_id: m.chat.id,
        text: `👋 Hi ${nick}! Welcome to Speak Up Alternative — practise IELTS and Multilevel speaking with real exam timers, record your answers and get instant score estimates and feedback.\n\nTap the button below to open the app.`,
        reply_markup: { inline_keyboard: [[{ text: '🎙 Open Speak Up Alternative', web_app: { url: URL_ } }]] } });
    }
    res.sendStatus(200);
  }));
  if (BOT_TOKEN && URL_) {
    const r = await tg('setWebhook', { url: URL_ + '/webhook', secret_token: secret, allowed_updates: ['message'] });
    console.log('Webhook:', r.ok ? 'ok' : r.description);
  }
}
