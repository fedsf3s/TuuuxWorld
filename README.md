# Tuuux AI

A runnable local-first starter for Tuuux AI: React + TypeScript + FastAPI + SQLite + Ollama, with real Google OAuth configuration and a PWA shell.

## Requirements
- Python 3.11+
- Node.js 20+
- Ollama (optional, for local AI)
- A Google OAuth web application client (required for real Google sign-in)

## Run backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env
uvicorn app.main:app --reload --port 8000
```

Google OAuth setup:
1. In Google Cloud Console create an OAuth 2.0 Client ID of type "Web application".
2. Add `http://localhost:8000/auth/google/callback` as an authorized redirect URI.
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and a long random `SESSION_SECRET` in `backend/.env`.
4. Add `http://localhost:5173` to authorized JavaScript origins if prompted.

## Run frontend
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173. The frontend proxies `/api` and `/auth` to FastAPI.

## Ollama
Install Ollama, then:
```bash
ollama pull qwen2.5:3b
```
Set `OLLAMA_MODEL=qwen2.5:3b` in backend/.env. If Ollama is unavailable, the UI clearly reports that the AI service is offline.

## Implemented in this starter
- Google OAuth authorization-code flow (real credentials required)
- Signed HTTP-only session cookie
- SQLite users, chats, and messages
- Chat creation, renaming, history, and message persistence
- Ollama chat completion endpoint
- Responsive React interface, theme toggle, PWA manifest/service worker

## Not yet implemented
Minecraft Java/Bedrock artifact generation, video understanding, universe/story editor, file upload processing, multi-user production deployment, account recovery, and cross-device hosting. These are deliberately marked as roadmap rather than represented as finished features.

## Security / deployment
- Keep `.env` private; never commit secrets.
- Set `COOKIE_SECURE=true` behind HTTPS in production.
- Use a strong random `SESSION_SECRET`.
- SQLite is suitable for local/single-instance use. For hosted multi-instance deployment use managed PostgreSQL and persistent storage.
- Hosting, domain, backups, and any cloud inference can cost money. Ollama inference is local and has no per-request API fee, but requires suitable hardware/electricity.


## Быстрый запуск на Windows

1. Установи **Python 3.11+** и **Node.js 20+**.
2. Распакуй архив в обычную папку.
3. Дважды нажми `START.bat`.
4. При первом запуске скрипты автоматически создадут Python-окружение и установят зависимости.
5. Сайт откроется по адресу `http://localhost:5173`.

Не закрывай два открывшихся окна терминала, пока пользуешься сайтом. Для остановки закрой оба окна.

**Важно:** это локальная тестовая версия. Для полноценного ИИ нужен запущенный Ollama с выбранной моделью; для входа через Google нужно заполнить `backend/.env` своими OAuth-данными. Эти настройки не входят в архив.
