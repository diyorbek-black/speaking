import { prompt } from './scoring.js';
const list = n => (process.env[n] || '').split(',').map(s => s.trim()).filter(Boolean);
let turn = 0;
// Kalitlarni navbat bilan sinaydi: biri limitga yetsa, keyingisi ishlaydi
async function withKeys(name, fn) {
  const keys = list(name);
  let last = new Error(name + ' yo‘q');
  for (let i = 0; i < keys.length; i++) {
    try { return await fn(keys[(turn++) % keys.length]); } catch (e) { last = e; }
  }
  throw last;
}
async function call(url, init) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}
const parse = t => JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));

const gemini = (file, mime, ctx) => withKeys('GEMINI_API_KEYS', async key => {
  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const d = await call(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      contents: [{ parts: [{ text: prompt(ctx) + '\nTranscribe the audio exactly (keep errors), then score it.' },
        { inline_data: { mime_type: mime.split(';')[0], data: file.toString('base64') } }] }] })
  });
  return parse(d.candidates[0].content.parts.map(p => p.text || '').join(''));
});

const transcribe = (file, mime) => withKeys('GROQ_API_KEYS', async key => {
  const fd = new FormData();
  fd.append('file', new Blob([file], { type: mime }), mime.includes('mp4') ? 'a.mp4' : mime.includes('ogg') ? 'a.ogg' : 'a.webm');
  fd.append('model', 'whisper-large-v3');
  fd.append('language', 'en');
  return (await call('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + key }, body: fd })).text;
});

const chat = (url, keyName, model, content) => withKeys(keyName, async key => {
  const d = await call(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ model, temperature: 0.2, messages: [{ role: 'user', content }] }) });
  return parse(d.choices[0].message.content);
});

export async function evaluate(file, mime, ctx) {
  let audio = null;
  try { audio = await gemini(file, mime, ctx); }
  catch (e) { console.warn('Gemini:', e.message); }
  if (audio) {
    if (!String(audio.transcript || '').trim()) {
      try { audio.transcript = await transcribe(file, mime); }
      catch (e) { console.warn('Groq transcribe:', e.message); }
    }
    return { ...audio, transcript: String(audio.transcript || '').trim(), source: 'audio' };
  }
  const transcript = String(await transcribe(file, mime) || '').trim();
  const content = `${prompt(ctx)}\nYou only have the transcript; estimate pronunciation conservatively.\nTranscript: """${transcript}"""`;
  let r;
  try { r = await chat('https://api.groq.com/openai/v1/chat/completions', 'GROQ_API_KEYS', 'openai/gpt-oss-120b', content); }
  catch (e) { console.warn('Groq:', e.message); r = await chat('https://openrouter.ai/api/v1/chat/completions', 'OPENROUTER_API_KEYS', process.env.OPENROUTER_MODEL || 'openrouter/free', content); }
  return { ...r, transcript, source: 'text' };
}
