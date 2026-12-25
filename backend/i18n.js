export const LANGS = ['en', 'uz'];
export const normLang = l => (l === 'uz' ? 'uz' : 'en');

const M = {
  en: {
    'err.openBot': 'Open the app from inside the Telegram bot.',
    'err.server': 'Server error. Please try again.',
    'err.recording': 'The recording is incomplete.',
    'err.busy': 'Your previous answer is still being checked.',
    'err.limit': 'Daily limit reached.',
    'err.adminOnly': 'Admin access required.',
    'err.invalid': 'Invalid request.',
    'err.reasonRequired': 'Please write a reason.',
    'err.durationRequired': 'Please choose a duration.',
    'err.cannotRestrictAdmin': 'Admins cannot be restricted.',
    'err.userNotFound': 'User not found.',
    'guard.banned': 'You have been banned. Reason: {reason}',
    'guard.blocked': 'You have been temporarily blocked. Reason: {reason}',
    'guard.blockedUntil': 'You have been temporarily blocked until {until}. Reason: {reason}',
    'bot.welcome': '👋 Hi {nick}! Welcome to Speak Up Alternative — practise IELTS and Multilevel speaking with real exam timers, record your answers and get instant score estimates and feedback.\n\nTap the button below to open the app.',
    'bot.open': '🎙 Open Speak Up Alternative',
    'notify.banned': '⛔️ You have been banned from using the bot.',
    'notify.blocked': '⏳ You have been temporarily blocked.',
    'notify.freeUnlimited': '🎁 You have been granted unlimited free access.',
    'notify.freeLimited': '🎁 As a bonus, you have been granted {duration} of free access.',
    'notify.cleared': '✅ All restrictions have been removed.',
    'notify.reason': 'Reason: {reason}',
    'notify.duration': 'Duration: {duration}',
    'notify.until': 'Valid until: {until}',
    'dur.hour1': '1 hour',
    'dur.day1': '1 day',
    'dur.days': '{n} days',
    'dur.week1': '1 week',
    'dur.hours': '{n} hours',
  },
  uz: {
    'err.openBot': 'Ilovani Telegram bot ichidan oching.',
    'err.server': 'Server xatosi. Qayta urinib ko‘ring.',
    'err.recording': 'Yozuv to‘liq kelmadi.',
    'err.busy': 'Oldingi javob hali tekshirilmoqda.',
    'err.limit': 'Kunlik limit tugadi.',
    'err.adminOnly': 'Admin huquqi talab qilinadi.',
    'err.invalid': 'Noto‘g‘ri so‘rov.',
    'err.reasonRequired': 'Sababini yozing.',
    'err.durationRequired': 'Muddatni tanlang.',
    'err.cannotRestrictAdmin': 'Adminni cheklab bo‘lmaydi.',
    'err.userNotFound': 'Foydalanuvchi topilmadi.',
    'guard.banned': 'Siz ban qilingansiz. Sabab: {reason}',
    'guard.blocked': 'Siz vaqtincha bloklangansiz. Sabab: {reason}',
    'guard.blockedUntil': 'Siz vaqtincha bloklangansiz ({until} gacha). Sabab: {reason}',
    'bot.welcome': '👋 Salom {nick}! Speak Up Alternative’ga xush kelibsiz — haqiqiy imtihon taymerlari bilan IELTS va Multilevel speaking mashq qiling, javoblaringizni yozib oling va darhol taxminiy ball hamda fikr-mulohaza oling.\n\nIlovani ochish uchun quyidagi tugmani bosing.',
    'bot.open': '🎙 Speak Up Alternative’ni ochish',
    'notify.banned': '⛔️ Siz botdan ban qilingansiz.',
    'notify.blocked': '⏳ Siz vaqtincha bloklandingiz.',
    'notify.freeUnlimited': '🎁 Sizga cheksiz bepul foydalanish berildi.',
    'notify.freeLimited': '🎁 Sizga bonus sifatida {duration} bepul foydalanish qo‘shib berildi.',
    'notify.cleared': '✅ Barcha cheklovlar olib tashlandi.',
    'notify.reason': 'Sabab: {reason}',
    'notify.duration': 'Muddat: {duration}',
    'notify.until': 'Amal qiladi: {until}',
    'dur.hour1': '1 soat',
    'dur.day1': '1 kun',
    'dur.days': '{n} kun',
    'dur.week1': '1 hafta',
    'dur.hours': '{n} soat',
  },
};

export function t(lang, key, vars = {}) {
  const dict = M[normLang(lang)];
  const s = dict[key] ?? M.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

export function formatDuration(hours, lang = 'en') {
  const h = Number(hours) || 0;
  const l = normLang(lang);
  if (h === 1) return t(l, 'dur.hour1');
  if (h === 24) return t(l, 'dur.day1');
  if (h === 168) return t(l, 'dur.week1');
  if (h > 1 && h % 24 === 0) return t(l, 'dur.days', { n: h / 24 });
  return t(l, 'dur.hours', { n: h });
}

export function formatDateTime(value, lang = 'en') {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(normLang(lang) === 'uz' ? 'uz-UZ' : 'en-GB', { timeZone: 'Asia/Tashkent' });
}
