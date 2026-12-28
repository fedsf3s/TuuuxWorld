import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from urllib.parse import urlencode

import httpx
from authlib.integrations.starlette_client import OAuth
from dotenv import load_dotenv
from fastapi import FastAPI, Depends, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from starlette.middleware.sessions import SessionMiddleware

from .database import Base, engine, get_db
from .models import User, Chat, Message

load_dotenv()
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
SESSION_SECRET = os.getenv("SESSION_SECRET", "unsafe-dev-secret-change-me")
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield

app = FastAPI(title="Tuuux AI API", version="0.1.0", lifespan=lifespan)
app.add_middleware(SessionMiddleware, secret_key=SESSION_SECRET, same_site="lax", https_only=COOKIE_SECURE, session_cookie="tuuux_session")
app.add_middleware(CORSMiddleware, allow_origins=[x.strip() for x in os.getenv("CORS_ORIGINS", FRONTEND_URL).split(",") if x.strip()], allow_credentials=False, allow_methods=["*"], allow_headers=["*"])

oauth = OAuth()
client_id = os.getenv("GOOGLE_CLIENT_ID")
client_secret = os.getenv("GOOGLE_CLIENT_SECRET")
if client_id and client_secret:
    oauth.register(
        name="google",
        client_id=client_id,
        client_secret=client_secret,
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile"},
    )

class ChatCreate(BaseModel):
    title: str = Field(default="Новый чат", max_length=200)

class ChatRename(BaseModel):
    title: str = Field(min_length=1, max_length=200)

class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=20000)

class GuestChatMessage(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=12000)

class GuestChatRequest(BaseModel):
    messages: list[GuestChatMessage] = Field(min_length=1, max_length=30)

def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    uid = request.session.get("user_id")
    if not uid:
        raise HTTPException(status_code=401, detail="Войдите через Google, чтобы продолжить.")
    user = db.get(User, uid)
    if not user:
        request.session.clear()
        raise HTTPException(status_code=401, detail="Сессия истекла. Войдите снова.")
    return user

def chat_dict(chat: Chat):
    return {"id": chat.id, "title": chat.title, "created_at": chat.created_at.isoformat(), "updated_at": chat.updated_at.isoformat()}

def message_dict(msg: Message):
    return {"id": msg.id, "role": msg.role, "content": msg.content, "created_at": msg.created_at.isoformat()}


@app.post("/api/guest-chat")
async def guest_chat(data: GuestChatRequest):
    """Unauthenticated chat endpoint; supports Gemini first, then Groq."""
    system_prompt = (
        "Ты TUUX — дружелюбный и компетентный ИИ-помощник платформы Tuuux AI. "
        "Отвечай на языке пользователя. Помогай с программированием, Minecraft, "
        "творчеством и обычными вопросами. Будь честным и не выдумывай выполненные действия."
    )
    gemini_key = os.getenv("GEMINI_API_KEY")
    groq_key = os.getenv("GROQ_API_KEY")

    try:
        async with httpx.AsyncClient(timeout=90) as client:
            if gemini_key:
                model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
                contents = []
                for item in data.messages:
                    contents.append({
                        "role": "model" if item.role == "assistant" else "user",
                        "parts": [{"text": item.content}],
                    })
                response = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                    headers={"x-goog-api-key": gemini_key, "Content-Type": "application/json"},
                    json={
                        "systemInstruction": {"parts": [{"text": system_prompt}]},
                        "contents": contents,
                        "generationConfig": {"temperature": 0.7, "maxOutputTokens": 2048},
                    },
                )
                response.raise_for_status()
                payload = response.json()
                answer = "".join(
                    part.get("text", "")
                    for part in payload["candidates"][0]["content"]["parts"]
                ).strip()
                provider_model = model
            elif groq_key:
                model = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
                messages = [{"role": "system", "content": system_prompt}]
                messages.extend([m.model_dump() for m in data.messages])
                response = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
                    json={"model": model, "messages": messages, "temperature": 0.7, "max_completion_tokens": 2048},
                )
                response.raise_for_status()
                answer = response.json()["choices"][0]["message"]["content"].strip()
                provider_model = model
            else:
                raise HTTPException(status_code=503, detail="ИИ-сервер ещё не настроен: добавьте GEMINI_API_KEY в секреты Hugging Face.")
        if not answer:
            raise ValueError("Пустой ответ модели")
        return {"content": answer, "model": provider_model}
    except HTTPException:
        raise
    except httpx.HTTPStatusError as exc:
        status_code = exc.response.status_code
        if status_code in (401, 403):
            raise HTTPException(status_code=502, detail="API-ключ ИИ не принят. Проверьте секрет в настройках backend.")
        if status_code == 429:
            raise HTTPException(status_code=429, detail="Сервис ИИ временно ограничил запросы. Попробуйте позже.")
        raise HTTPException(status_code=502, detail=f"Ошибка провайдера ИИ: HTTP {status_code}.")
    except (httpx.TimeoutException, httpx.RequestError):
        raise HTTPException(status_code=504, detail="Сервис ИИ не ответил вовремя. Попробуйте ещё раз.")
    except Exception:
        raise HTTPException(status_code=502, detail="Не удалось обработать ответ ИИ. Попробуйте ещё раз.")

@app.get("/health")
def health():
    return {"ok": True, "app": "Tuuux AI"}

@app.get("/auth/google")
async def google_login(request: Request):
    if not client_id or not client_secret:
        raise HTTPException(status_code=503, detail="Google OAuth не настроен. Добавьте GOOGLE_CLIENT_ID и GOOGLE_CLIENT_SECRET в backend/.env.")
    redirect_uri = request.url_for("google_callback")
    return await oauth.google.authorize_redirect(request, redirect_uri)

@app.get("/auth/google/callback", name="google_callback")
async def google_callback(request: Request, db: Session = Depends(get_db)):
    if not client_id or not client_secret:
        raise HTTPException(status_code=503, detail="Google OAuth не настроен.")
    try:
        token = await oauth.google.authorize_access_token(request)
        info = token.get("userinfo")
        if not info:
            info = await oauth.google.parse_id_token(request, token)
    except Exception:
        return RedirectResponse(FRONTEND_URL + "/?auth_error=google")
    if not info or not info.get("sub") or not info.get("email"):
        return RedirectResponse(FRONTEND_URL + "/?auth_error=profile")
    user = db.query(User).filter(User.google_sub == info["sub"]).first()
    if not user:
        user = User(google_sub=info["sub"], email=info["email"], name=info.get("name") or "TUUX Creator", picture=info.get("picture"))
        db.add(user)
    else:
        user.email = info["email"]
        user.name = info.get("name") or user.name
        user.picture = info.get("picture")
    db.commit()
    db.refresh(user)
    request.session.clear()
    request.session["user_id"] = user.id
    return RedirectResponse(FRONTEND_URL)

@app.post("/auth/logout")
def logout(request: Request):
    request.session.clear()
    return {"ok": True}

@app.get("/api/me")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "name": user.name, "email": user.email, "picture": user.picture}

@app.get("/api/chats")
def list_chats(user: User = Depends(current_user), db: Session = Depends(get_db)):
    chats = db.query(Chat).filter(Chat.user_id == user.id).order_by(Chat.updated_at.desc()).all()
    return [chat_dict(c) for c in chats]

@app.post("/api/chats")
def create_chat(data: ChatCreate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    chat = Chat(title=data.title.strip() or "Новый чат", user_id=user.id)
    db.add(chat); db.commit(); db.refresh(chat)
    return chat_dict(chat)

@app.patch("/api/chats/{chat_id}")
def rename_chat(chat_id: int, data: ChatRename, user: User = Depends(current_user), db: Session = Depends(get_db)):
    chat = db.query(Chat).filter(Chat.id == chat_id, Chat.user_id == user.id).first()
    if not chat: raise HTTPException(404, "Чат не найден")
    chat.title = data.title.strip()
    db.commit(); db.refresh(chat)
    return chat_dict(chat)

@app.delete("/api/chats/{chat_id}")
def delete_chat(chat_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    chat = db.query(Chat).filter(Chat.id == chat_id, Chat.user_id == user.id).first()
    if not chat: raise HTTPException(404, "Чат не найден")
    db.delete(chat); db.commit()
    return {"ok": True}

@app.get("/api/chats/{chat_id}/messages")
def get_messages(chat_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    chat = db.query(Chat).filter(Chat.id == chat_id, Chat.user_id == user.id).first()
    if not chat: raise HTTPException(404, "Чат не найден")
    return [message_dict(m) for m in chat.messages]

@app.post("/api/chats/{chat_id}/messages")
async def send_message(chat_id: int, data: MessageCreate, user: User = Depends(current_user), db: Session = Depends(get_db)):
    chat = db.query(Chat).filter(Chat.id == chat_id, Chat.user_id == user.id).first()
    if not chat: raise HTTPException(404, "Чат не найден")
    user_msg = Message(role="user", content=data.content.strip(), chat_id=chat.id)
    db.add(user_msg); db.commit(); db.refresh(user_msg)
    history = [{"role": m.role, "content": m.content} for m in chat.messages[-20:]]
    system = {"role": "system", "content": "Ты TUUX — дружелюбный, умный ИИ-помощник платформы Tuuux AI. Отвечай на языке пользователя. Будь полезным и честным: не утверждай, что функции выполнены, если это не так."}
    base = os.getenv("OLLAMA_URL", "http://localhost:11434").rstrip("/")
    model = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
    try:
        async with httpx.AsyncClient(timeout=180) as client:
            response = await client.post(base + "/api/chat", json={"model": model, "messages": [system] + history, "stream": False})
            response.raise_for_status()
            answer = response.json().get("message", {}).get("content", "").strip()
        if not answer: raise ValueError("Empty model response")
    except httpx.ConnectError:
        answer = "Я TUUX! Но сейчас локальная ИИ-модель недоступна. Запусти Ollama и загрузи модель командой `ollama pull qwen2.5:3b`, затем повтори запрос."
    except Exception as exc:
        answer = f"Не удалось получить ответ от Ollama ({type(exc).__name__}). Проверь, что Ollama запущена и модель {model} установлена."
    assistant_msg = Message(role="assistant", content=answer, chat_id=chat.id)
    db.add(assistant_msg); chat.updated_at = datetime.now(timezone.utc); db.commit(); db.refresh(assistant_msg)
    return {"user_message": message_dict(user_msg), "assistant_message": message_dict(assistant_msg)}

@app.get("/api/status")
def status():
    return {
        "google_oauth_configured": bool(client_id and client_secret),
        "ai_provider": "Ollama",
        "ollama_model": os.getenv("OLLAMA_MODEL", "qwen2.5:3b"),
        "modules": {"chat": "implemented", "minecraft_studio": "roadmap", "universe_studio": "roadmap", "video_analysis": "roadmap", "file_uploads": "roadmap"}
    }
