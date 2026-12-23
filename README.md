# SpeakUp

Telegram Mini App for IELTS Speaking and Multilevel Speaking practice.

## Structure

- `backend/` — Express + PostgreSQL API, Telegram webhook, audio upload
- `frontend/index.html` — Telegram Mini App UI (Home, Exam, Results, Recordings, Profile)
- `schema.sql` — PostgreSQL tables
- `.env.example` — Environment variables template

## Deploy (Render.com)

1. Push this folder to GitHub.
2. Render → New → Web Service → connect GitHub repo.
3. Root Directory: `backend`
4. Build Command: `npm install`
5. Start Command: `npm start`
6. Add Environment Variables from `.env.example` (replace placeholder values).
7. Set `PUBLIC_URL` to your Render app URL.
8. Set Telegram webhook:
   `https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=<PUBLIC_URL>/webhook`
9. Import `schema.sql` into your PostgreSQL database.

## Bot

Username: `@speakup_alternative_bot`
