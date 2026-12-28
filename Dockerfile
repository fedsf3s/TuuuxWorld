FROM python:3.11-slim

WORKDIR /app

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/app ./app

ENV PORT=7860
ENV FRONTEND_URL=https://fedsf3s.github.io/TuuuxWorld
ENV CORS_ORIGINS=https://fedsf3s.github.io
ENV DATABASE_URL=sqlite:////tmp/tuuux_ai.db
ENV PYTHONUNBUFFERED=1

EXPOSE 7860

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
