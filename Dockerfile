FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*

RUN git clone --depth 1 https://github.com/fedsf3s/TuuuxWorld.git /src

WORKDIR /src/backend
RUN pip install --no-cache-dir -r requirements.txt

ENV PORT=7860
ENV FRONTEND_URL=https://fedsf3s.github.io/TuuuxWorld
ENV CORS_ORIGINS=https://fedsf3s.github.io
ENV DATABASE_URL=sqlite:////tmp/tuuux_ai.db
ENV PYTHONUNBUFFERED=1

EXPOSE 7860
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
