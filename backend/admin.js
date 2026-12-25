import crypto from 'crypto';
import { normLang, t, formatDuration, formatDateTime } from './i18n.js';
const { BOT_TOKEN = '', ADMIN_IDS = '', RENDER_EXTERNAL_URL: URL_ = '' } = process.env;
export const isAdmin = id => ADMIN_IDS.split(',').map(s => s.trim()).includes(String(id));
// muddati tugagan cheklov hisobga olinmaydi
export const status = u => u.status && (!u.until || new Date(u.until) > new Date()) ? u.status : null;

const tg = (method, body) => fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(e => ({ ok: false, description: e.message }));
const reqLang = req => normLang(req.get('x-lang') || req.user?.lang);

function notice(st, { hours, reason, until, lang }) {
  const l = normLang(lang), lines = [];
  if (!st) lines.push(t(l, 'notify.cleared'));
  else if (st === 'banned') lines.push(t(l, 'notify.banned'));
  else if (st === 'blocked') lines.push(t(l, 'notify.blocked'));
  else if (st === 'free') {
    if (until) {
      lines.push(t(l, 'notify.freeLimited', { duration: formatDuration(hours, l) }));
      lines.push(t(l, 'notify.until', { until: formatDateTime(until, l) }));
    } else lines.push(t(l, 'notify.freeUnlimited'));
  }
  if (st === 'blocked' && until) {
    lines.push(t(l, 'notify.duration', { duration: formatDuration(hours, l) }));
    lines.push(t(l, 'notify.until', { until: formatDateTime(until, l) }));
  }
  if (st && reason) lines.push(t(l, 'notify.reason', { reason }));
  return lines.join('\n');
}

export function adminRoutes(app, q, guard, wrap) {
  const only = (req, res, next) => isAdmin(req.user.tg_id) ? next() : res.status(403).json({ error: t(reqLang(req), 'err.adminOnly') });
  app.get('/api/admin/users', guard, only, wrap(async (req, res) => {
    const s = `%${String(req.query.q || '').replace(/^@/, '')}%`;
    const rows = await q(`SELECT u.tg_id::text AS id, u.username, u.name, u.first_name, u.status, u.until, u.reason, count(a.id)::int AS answers
      FROM sp_users u LEFT JOIN sp_answers a USING (tg_id)
      WHERE concat_ws(' ', u.name, u.first_name, u.username, u.tg_id::text) ILIKE $1 GROUP BY u.tg_id ORDER BY u.created_at DESC LIMIT 200`, [s]);
    res.json(rows.map(u => ({ ...u, status: status(u) })));
  }));
  app.post('/api/admin/users/:id', guard, only, wrap(async (req, res) => {
    const id = String(req.params.id), { action } = req.body;
    const reason = String(req.body.reason || '').trim().slice(0, 300), hours = Math.min(Math.max(Number(req.body.hours) || 0, 0), 8760);
    const st = { ban: 'banned', block: 'blocked', free: 'free', clear: null }[action];
    if (st === undefined || !/^\d+$/.test(id)) return res.status(400).json({ error: t(reqLang(req), 'err.invalid') });
    if (st && !reason) return res.status(400).json({ error: t(reqLang(req), 'err.reasonRequired') });
    if (action === 'block' && !hours) return res.status(400).json({ error: t(reqLang(req), 'err.durationRequired') });
    if (isAdmin(id) && (action === 'ban' || action === 'block')) return res.status(400).json({ error: t(reqLang(req), 'err.cannotRestrictAdmin') });
    const until = st && action !== 'ban' && hours ? new Date(Date.now() + hours * 3600e3) : null;
    const rows = await q('UPDATE sp_users SET status=$1, until=$2, reason=$3 WHERE tg_id=$4 RETURNING tg_id, lang', [st, until, st ? reason : null, id]);
    if (!rows.length) return res.status(404).json({ error: t(reqLang(req), 'err.userNotFound') });
    const sent = await tg('sendMessage', { chat_id: id, text: notice(st, { hours, reason, until, lang: rows[0].lang }) });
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
      const [u] = await q(`INSERT INTO sp_users (tg_id, username, first_name) VALUES ($1,$2,$3)
        ON CONFLICT (tg_id) DO UPDATE SET username=$2, first_name=$3 RETURNING lang`, [f.id, f.username || null, f.first_name || null]);
      const lang = normLang(u?.lang);
      await tg('sendMessage', { chat_id: m.chat.id,
        text: t(lang, 'bot.welcome', { nick }),
        reply_markup: { inline_keyboard: [[{ text: t(lang, 'bot.open'), web_app: { url: URL_ } }]] } });
    }
    res.sendStatus(200);
  }));
  if (BOT_TOKEN && URL_) {
    const r = await tg('setWebhook', { url: URL_ + '/webhook', secret_token: secret, allowed_updates: ['message'] });
    console.log('Webhook:', r.ok ? 'ok' : r.description);
  }
}
