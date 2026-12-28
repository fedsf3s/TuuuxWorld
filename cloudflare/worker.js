const API = "https://generativelanguage.googleapis.com/v1beta";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};
const modelId = (value) => value === "rtp" ? "gemini-3.5-flash" : "gemini-3.5-flash-lite";
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" }
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (path === "/health") return json({ status: "ok", service: "Tuuux AI" });
    if (!env.GEMINI_API_KEY) return json({ error: "Не настроен GEMINI_API_KEY в Cloudflare Secrets." }, 500);

    try {
      if (path === "/api/test" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const model = modelId(body.model);
        const response = await fetch(`${API}/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Ответь одним словом: подключено." }] }], generationConfig: { maxOutputTokens: 20 } })
        });
        const data = await response.json();
        if (!response.ok) return json({ error: data.error?.message || "Проверка модели не прошла." }, response.status);
        return json({ status: "ok", model });
      }

      if (path === "/api/guest-chat" && request.method === "POST") {
        const body = await request.json();
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const contents = messages.map(m => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: String(m.content || "").slice(0, 12000) }]
        }));
        const response = await fetch(`${API}/models/${modelId(body.model)}:generateContent?key=${env.GEMINI_API_KEY}`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents, generationConfig: { temperature: 0.7, maxOutputTokens: 4096 } })
        });
        const data = await response.json();
        if (!response.ok) return json({ error: data.error?.message || "Ошибка Gemini Chat API." }, response.status);
        const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "Не удалось получить ответ.";
        return json({ content: answer });
      }

      if (path === "/api/homework" && request.method === "POST") {
        const body = await request.json();
        const prompt = String(body.prompt || "").trim();
        const images = Array.isArray(body.images) ? body.images.slice(0,5) : [];
        const frames = Array.isArray(body.frames) ? body.frames.slice(0,12) : [];
        if (!prompt && !images.length && !frames.length) return json({ error: "Напиши задание или прикрепи фото/видео." }, 400);
        const parts = [{ text: `Ты — доброжелательный русскоязычный помощник по учёбе. Помогай понять домашнее задание, объясняй решение пошагово и простыми словами. Если пользователь просит только ответ, дай его, но по возможности добавь короткую проверку. Внимательно прочитай текст на изображениях. Если что-то неразборчиво, уточни, не выдумывай условие. Кадры видео идут по времени; укажи, что именно видно, и учитывай пропуски между кадрами.\n\nЗадание пользователя: ${prompt.slice(0,6000) || "Определи задание по прикреплённым материалам и помоги выполнить его."}\nДлительность видео: ${Number(body.duration || 0).toFixed(2)} секунд.` }];
        for (const img of images) { if (typeof img?.data === "string" && img.data.length <= 11000000 && /^image\//.test(img.mimeType || "")) parts.push({ inline_data: { mime_type: img.mimeType, data: img.data } }); }
        for (const frame of frames) { if (typeof frame?.data === "string" && frame.data.length <= 1100000) { parts.push({ text: `Кадр видео на отметке ${Number(frame.time || 0).toFixed(2)} секунд:` }); parts.push({ inline_data: { mime_type: "image/jpeg", data: frame.data } }); } }
        const response = await fetch(`${API}/models/${modelId(body.model)}:generateContent?key=${env.GEMINI_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { temperature: 0.4, maxOutputTokens: 6000 } }) });
        const data = await response.json();
        if (!response.ok) return json({ error: data.error?.message || "Ошибка сервиса домашней работы." }, response.status);
        const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "Не удалось получить ответ.";
        return json({ content: answer });
      }

      if (path === "/api/analyze-video" && request.method === "POST") {
        const body = await request.json();
        const prompt = String(body.prompt || "").trim();
        const frames = Array.isArray(body.frames) ? body.frames : [];
        if (!prompt) return json({ error: "Напиши, что нужно узнать из видео." }, 400);
        if (!frames.length || frames.length > 24) return json({ error: "Нужно передать от 1 до 24 кадров видео." }, 400);
        const parts = [{ text: `Ты анализируешь видео по извлечённым кадрам. Имя файла: ${String(body.fileName || "video").slice(0,160)}. Длительность: ${Number(body.duration || 0).toFixed(2)} секунд. Кадры идут по порядку, перед каждым указана временная отметка. Не выдумывай невидимые события; отмечай пропуски между кадрами. Отвечай на русском и используй таймкоды.\n\nЗадача: ${prompt.slice(0,5000)}` }];
        for (const frame of frames) {
          if (!frame || typeof frame.data !== "string" || frame.data.length > 1400000) continue;
          const time = Number(frame.time);
          parts.push({ text: `Кадр на отметке ${Number.isFinite(time) ? time.toFixed(2) : "?"} секунд:` });
          parts.push({ inline_data: { mime_type: "image/jpeg", data: frame.data } });
        }
        if (parts.length < 3) return json({ error: "Не удалось получить изображения кадров." }, 400);
        const response = await fetch(`${API}/models/${modelId(body.model)}:generateContent?key=${env.GEMINI_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { temperature: 0.3, maxOutputTokens: 6000 } }) });
        const data = await response.json();
        if (!response.ok) return json({ error: data.error?.message || "Ошибка анализа видео через Gemini." }, response.status);
        const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "ИИ не смог описать выбранные кадры.";
        return json({ content: answer });
      }

      if (path === "/api/generate-image" && request.method === "POST") {
        const { prompt = "" } = await request.json();
        if (!String(prompt).trim()) return json({ error: "Напиши описание картинки." }, 400);
        // Image generation uses a dedicated Nano Banana model, not the selected text model.
        const response = await fetch(`${API}/interactions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
          body: JSON.stringify({
            model: "gemini-3.1-flash-image",
            input: String(prompt).slice(0, 4000),
            response_format: { type: "image", aspect_ratio: "1:1" }
          })
        });
        const data = await response.json();
        if (!response.ok) return json({ error: data.error?.message || data.message || "Ошибка генерации изображения.", upstreamStatus: response.status }, response.status);
        const image = data.output_image || (data.steps || []).flatMap(step => step.content || []).find(item => item.type === "image" && item.data);
        if (!image?.data) return json({ error: "Модель не вернула изображение. Попробуй другое описание." }, 502);
        return json({ data: image.data, mimeType: image.mime_type || "image/png" });
      }

      if (path === "/api/generate-video" && request.method === "POST") {
        const { prompt = "" } = await request.json();
        if (!String(prompt).trim()) return json({ error: "Напиши описание видео." }, 400);
        const response = await fetch(`${API}/interactions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
          body: JSON.stringify({
            model: "gemini-omni-1.2-flash",
            input: String(prompt).slice(0, 4000),
            background: true,
            store: true,
            generation_config: { video_config: { task: "text_to_video" } },
            response_format: { type: "video", aspect_ratio: "16:9", duration: "8s", resolution: "720p" }
          })
        });
        const data = await response.json();
        if (!response.ok) return json({ error: data.error?.message || data.message || "Ошибка запуска генерации видео. Возможно, API не включён для этого ключа." }, response.status);
        if (!data.id) return json({ error: "Сервис видео не вернул идентификатор задачи." }, 502);
        return json({ id: data.id, status: data.status || "processing" }, 202);
      }

      if (path === "/api/video-status" && request.method === "GET") {
        const id = url.searchParams.get("id");
        if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return json({ error: "Неверный ID видео." }, 400);
        const response = await fetch(`${API}/interactions/${encodeURIComponent(id)}`, {
          headers: { "x-goog-api-key": env.GEMINI_API_KEY }
        });
        const data = await response.json();
        if (!response.ok) return json({ error: data.error?.message || "Не удалось проверить статус видео." }, response.status);
        if (data.status === "failed") return json({ status: "failed", error: data.error?.message || "Генерация видео не удалась." });
        if (data.status !== "completed") return json({ status: data.status || "processing" });
        const outputs = (data.steps || []).filter(s => s.type === "model_output").flatMap(s => s.content || []);
        const video = outputs.find(x => x.type === "video" && x.data) || outputs.find(x => x.data);
        if (!video) return json({ status: "failed", error: "Сервис завершил задачу, но не вернул видеофайл." }, 502);
        return json({ status: "completed", data: video.data, mimeType: video.mime_type || "video/mp4" });
      }

      return json({ error: "Not found", path, method: request.method, availableRoutes: ["/health", "/api/test", "/api/guest-chat", "/api/homework", "/api/analyze-video", "/api/generate-image", "/api/generate-video", "/api/video-status"] }, 404);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "Внутренняя ошибка сервера." }, 500);
    }
  }
};
