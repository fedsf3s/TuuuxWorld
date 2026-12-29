const API = "https://generativelanguage.googleapis.com/v1beta";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};
const modelId = (value) => value === "rtp" ? "gemini-3.5-flash" : "gemini-3.5-flash-lite";
const GITHUB_REPO = "fedsf3s/TuuuxWorld";
const toBase64 = (value) => {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
};
const safeModId = (value) => {
  const id = String(value || "tuuux_mod").toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/^[^a-z]+/, "mod_").slice(0, 40);
  return id || "tuuux_mod";
};
async function githubRequest(path, token, options = {}) {
  return fetch("https://api.github.com" + path, {
    ...options,
    headers: {
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
}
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
      if (path === "/api/create-mod" && request.method === "POST") {
        if (!env.GITHUB_TOKEN) return json({ error: "Нужно добавить секрет GITHUB_TOKEN в Cloudflare Worker. Он нужен только для отправки проекта в сборщик GitHub." }, 500);
        const body = await request.json();
        const name = String(body.name || "Новый Minecraft-мод").trim().slice(0, 80);
        const description = String(body.description || "").trim().slice(0, 5000);
        const kindMap = { story: "сюжетный мод с квестами и событиями", npc: "мод с NPC, скинами и диалогами", tool: "универсальный редактор историй" };
        const kind = kindMap[body.kind] || "Minecraft-мод";
        if (!description) return json({ error: "Опиши, что должен делать мод." }, 400);
        const modId = safeModId(name);
        const classBase = name.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, " ").trim().split(/\s+/).map(x => x ? x[0].toUpperCase()+x.slice(1) : "").join("").replace(/^[^A-Za-z]+/, "") || "TuuuxMod";
        const buildId = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
        const prompt = `Ты — опытный разработчик Minecraft Java модов для NeoForge 1.21.1 и Java 21. Создай полный компилируемый исходный код мода.
Название: ${name}
modId: ${modId}
Главный класс: ${classBase}Mod
Тип: ${kind}
Требования пользователя: ${description}

Верни ТОЛЬКО валидный JSON без Markdown строго такой формы:
{"entrypointClass":"${classBase}Mod","files":[{"path":"src/main/java/com/tuuux/${modId}/${classBase}Mod.java","content":"полный Java-код"}]}

Правила:
- Используй API NeoForge 21.1.x для Minecraft 1.21.1, Java 21.
- Главный класс обязан быть public class ${classBase}Mod с @Mod("${modId}") и корректным импортом net.neoforged.fml.common.Mod.
- Весь код должен компилироваться на NeoForge 21.1.172. Не используй Forge или Fabric API.
- Добавь все необходимые Java-классы, события, регистрацию предметов/блоков, меню и обработчики, которые нужны описанной функции.
- Пути файлов только внутри src/main/java/ или src/main/resources/. Для Java используй пакет com.tuuux.${modId}.
- Для ресурсов можно добавлять JSON: lang/ru_ru.json, models, blockstates, recipes, loot_tables, sounds и т.д. Не добавляй бинарные файлы или изображения; если нужны текстуры, создай корректные JSON-модели и укажи честно в README, что текстуры можно добавить отдельно.
- Не пиши TODO, псевдокод, заглушки, комментарии вместо реализации или инструкции вместо кода.
- Не включай build.gradle, settings.gradle, gradle wrapper или neoforge.mods.toml — сборщик создаст их сам.
- Не более 35 файлов, суммарно до 220000 символов. Укажи только необходимые файлы.
- Если требование невозможно реализовать корректно на этой версии, реализуй максимально близкий работающий вариант и объясни это в README.md внутри src/main/resources/.
- В ответе должен быть именно JSON с полными содержимыми файлов.`;
        const preferredModel = modelId(body.model);
        const fallbackModel = preferredModel === "gemini-3.5-flash" ? "gemini-3.5-flash-lite" : "gemini-3.5-flash";
        let response, data;
        for (const candidateModel of [preferredModel, fallbackModel]) {
          response = await fetch(`${API}/models/${candidateModel}:generateContent?key=${env.GEMINI_API_KEY}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.2, maxOutputTokens: 20000, responseMimeType: "application/json" }
            })
          });
          data = await response.json().catch(() => ({}));
          if (response.ok) break;
          const message = String(data.error?.message || "");
          const retryable = response.status === 429 || response.status >= 500 || /high demand|overloaded|temporarily unavailable|rate limit/i.test(message);
          if (!retryable || candidateModel === fallbackModel) {
            return json({ error: message || "ИИ не смог подготовить исходники мода. Попробуй ещё раз позже." }, response.status);
          }
        }
        const raw = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
        let project;
        try { project = JSON.parse(raw); } catch { return json({ error: "ИИ вернул некорректный формат исходников. Попробуй уточнить описание мода." }, 502); }
        if (!Array.isArray(project.files) || project.files.length < 1 || project.files.length > 35) return json({ error: "ИИ не вернул допустимый набор файлов мода." }, 502);
        const files = [];
        let total = 0;
        for (const file of project.files) {
          const filePath = String(file?.path || "");
          const content = String(file?.content || "");
          if (!(filePath.startsWith("src/main/java/") || filePath.startsWith("src/main/resources/")) || filePath.includes("..") || filePath.startsWith("/") || !content || content.length > 50000) continue;
          total += content.length;
          files.push({ path: filePath, content });
        }
        if (!files.length || total > 220000) return json({ error: "Проект получился слишком большим или не содержит исходников." }, 502);
        const entrypoint = String(project.entrypointClass || classBase + "Mod").replace(/[^A-Za-z0-9_]/g, "");
        const entryFile = files.find(f => f.path.endsWith("/" + entrypoint + ".java"));
        if (!entryFile || !entryFile.content.includes('@Mod("' + modId + '")')) return json({ error: "В проекте отсутствует корректный главный класс NeoForge. Попробуй ещё раз с более простым описанием." }, 502);
        const requestBody = { buildId, modId, name, kind, entrypointClass: entrypoint, files };
        const requestPath = `/repos/${GITHUB_REPO}/contents/minecraft/requests/${buildId}.json`;
        const saved = await githubRequest(requestPath, env.GITHUB_TOKEN, {
          method: "PUT",
          body: JSON.stringify({
            message: `TUUUX_MOD_BUILD:${buildId} - ${name}`,
            content: toBase64(JSON.stringify(requestBody))
          })
        });
        const savedData = await saved.json().catch(() => ({}));
        if (!saved.ok) return json({ error: savedData.message || "Не удалось передать проект в GitHub-сборщик. Проверь токен GITHUB_TOKEN и права Contents." }, 502);
        return json({ status: "queued", buildId, modId, actionsUrl: "https://github.com/" + GITHUB_REPO + "/actions/workflows/build-generated-mod.yml" }, 202);
      }

      if (path === "/api/mod-status" && request.method === "GET") {
        if (!env.GITHUB_TOKEN) return json({ error: "Не настроен GITHUB_TOKEN в Cloudflare." }, 500);
        const buildId = String(url.searchParams.get("buildId") || "");
        if (!/^[a-f0-9]{12}$/.test(buildId)) return json({ error: "Неверный ID сборки." }, 400);
        const runsResponse = await githubRequest(`/repos/${GITHUB_REPO}/actions/workflows/build-generated-mod.yml/runs?per_page=30`, env.GITHUB_TOKEN);
        const runsData = await runsResponse.json().catch(() => ({}));
        if (!runsResponse.ok) return json({ error: runsData.message || "Не удалось проверить статус GitHub Actions." }, 502);
        const run = (runsData.workflow_runs || []).find(item => String(item.head_commit?.message || "").includes("TUUUX_MOD_BUILD:" + buildId));
        if (!run) return json({ status: "queued" });
        if (run.status !== "completed") return json({ status: run.status === "queued" ? "queued" : "building" });
        if (run.conclusion !== "success") return json({ status: "failed", error: "GitHub не смог собрать этот мод. Открой журнал сборки и пришли ошибку, если нужна помощь.", actionsUrl: run.html_url });
        const releaseResponse = await githubRequest(`/repos/${GITHUB_REPO}/releases/tags/mod-${buildId}`, env.GITHUB_TOKEN);
        const release = await releaseResponse.json().catch(() => ({}));
        const jar = (release.assets || []).find(asset => String(asset.name || "").endsWith(".jar"));
        if (!releaseResponse.ok || !jar) return json({ status: "building" });
        return json({ status: "completed", downloadUrl: jar.browser_download_url, fileName: jar.name, actionsUrl: run.html_url });
      }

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

      return json({ error: "Not found", path, method: request.method, availableRoutes: ["/health", "/api/test", "/api/guest-chat", "/api/homework", "/api/analyze-video", "/api/create-mod", "/api/mod-status"] }, 404);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "Внутренняя ошибка сервера." }, 500);
    }
  }
};
