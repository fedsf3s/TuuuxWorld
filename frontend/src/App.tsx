import { useEffect, useRef, useState } from "react";
import { Plus, MessageSquare, Settings, Sun, Moon, Send, Sparkles, Menu, X, Pencil, Trash2, Bot, Hammer, Clapperboard, Paperclip, Video, Download } from "lucide-react";

type Chat = {id:number; title:string; created_at:string; updated_at:string};
type Message = {id:number; role:"user"|"assistant"; content:string; created_at:string};
const STORAGE_KEY = "tuuux_guest_chats_v1";
const API_BASE = "https://odd-flower-2c71.dgeey222.workers.dev";
const MODEL_KEY = "tuuux_model_v1";
type StoredData = {chats:Chat[]; messages:Record<number,Message[]>};
export default function App(){
  const [chats,setChats]=useState<Chat[]>([]), [active,setActive]=useState<number|null>(null), [messages,setMessages]=useState<Message[]>([]);
  const [draft,setDraft]=useState(""), [busy,setBusy]=useState(false), [dark,setDark]=useState(true), [sidebar,setSidebar]=useState(true), [section,setSection]=useState("chat"), [error,setError]=useState("");
  const [studioKind,setStudioKind]=useState("story");
  const [hwText,setHwText]=useState("");
  const [hwImages,setHwImages]=useState<File[]>([]);
  const [hwVideo,setHwVideo]=useState<File|null>(null);
  const [hwBusy,setHwBusy]=useState(false),[hwAnswer,setHwAnswer]=useState(""),[hwError,setHwError]=useState("");
  const [videoFile,setVideoFile]=useState<File|null>(null),[videoQuestion,setVideoQuestion]=useState("Разбери видео по кадрам, опиши события по порядку и укажи время."),[videoBusy,setVideoBusy]=useState(false),[videoAnswer,setVideoAnswer]=useState(""),[videoError,setVideoError]=useState("");
  const [modBusy,setModBusy]=useState(false),[modStatus,setModStatus]=useState(""),[modError,setModError]=useState(""),[modDownloadUrl,setModDownloadUrl]=useState(""),[modBuildId,setModBuildId]=useState("");
  const [studioName,setStudioName]=useState("Старый дом");
  const [studioDescription,setStudioDescription]=useState("");
  const [messageStore,setMessageStore]=useState<Record<number,Message[]>>({});
  const [storageReady,setStorageReady]=useState(false);
  const [selectedModel,setSelectedModel]=useState<"tuux"|"rtp">(()=>{try{return localStorage.getItem(MODEL_KEY)==="rtp"?"rtp":"tuux";}catch{return "tuux";}});
  const [connectionState,setConnectionState]=useState("Не проверено");
  const [connectionBusy,setConnectionBusy]=useState(false);
  useEffect(()=>{try{localStorage.setItem(MODEL_KEY,selectedModel);}catch{}},[selectedModel]);
  const checkConnection=async()=>{setConnectionBusy(true);setConnectionState("Проверяю...");try{const r=await fetch(API_BASE+"/api/test",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:selectedModel})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||d.detail||("Ошибка "+r.status));setConnectionState("Подключено · "+(d.model||selectedModel));}catch(e){setConnectionState(e instanceof Error?e.message:"Не удалось подключиться");}finally{setConnectionBusy(false);}};
  const end=useRef<HTMLDivElement>(null);
  useEffect(()=>{try{const raw=localStorage.getItem(STORAGE_KEY);if(raw){const saved=JSON.parse(raw) as StoredData;setChats(saved.chats||[]);setMessageStore(saved.messages||{});const first=saved.chats?.[0];if(first){setActive(first.id);setMessages(saved.messages?.[first.id]||[]);}}}catch{localStorage.removeItem(STORAGE_KEY);}finally{setStorageReady(true);}},[]);
  useEffect(()=>{end.current?.scrollIntoView({behavior:"smooth"});},[messages,busy]);
  useEffect(()=>{if(storageReady)localStorage.setItem(STORAGE_KEY,JSON.stringify({chats,messages:messageStore}));},[chats,messageStore,storageReady]);
  const choose=(id:number)=>{setActive(id);setMessages(messageStore[id]||[]);setSection("chat");setError("");};
  const newChat=()=>{const id=Date.now();const c:Chat={id,title:"Новый чат",created_at:new Date().toISOString(),updated_at:new Date().toISOString()};setChats(p=>[c,...p]);setMessageStore(p=>({...p,[id]:[]}));setActive(id);setMessages([]);setSection("chat");setError("");};
  const send=async(override?:string)=>{
    const outgoing=(override??draft).trim();
    if(!outgoing||busy)return;
    let id=active;
    if(!id){id=Date.now();const c:Chat={id,title:outgoing.slice(0,40),created_at:new Date().toISOString(),updated_at:new Date().toISOString()};setChats(p=>[c,...p]);setActive(id);}
    const text=outgoing;
    setDraft("");setBusy(true);setError("");
    const now=new Date().toISOString();
    const userMsg:Message={id:Date.now(),role:"user",content:text,created_at:now};
    const prior=(messageStore[id]||messages).filter(m=>!m.content.startsWith("Я сохранил твоё сообщение"));
    const pending=[...prior,userMsg];
    setMessages(pending);setMessageStore(p=>({...p,[id!]:pending}));
    setChats(p=>p.map(x=>x.id===id?{...x,title:x.title==="Новый чат"?text.slice(0,40):x.title,updated_at:now}:x));
    const isModRequest=/(?:сделай|создай|сгенерируй|собери|напиши|разработай|нужен|хочу).{0,100}(?:minecraft|майнкрафт|мод|\\.jar)|(?:minecraft|майнкрафт).{0,100}(?:мод|\\.jar)/i.test(text);
    try{
      if(!API_BASE)throw new Error("ИИ-сервер ещё не подключён.");
      let answerText="";
      if(isModRequest){
        setSection("chat");
        const start=await fetch(API_BASE+"/api/create-mod",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:selectedModel,name:"Tuuux Mod",kind:"story",description:text})});
        const created=await start.json().catch(()=>({}));
        if(!start.ok)throw new Error(created.error||("Не удалось запустить создание мода: "+start.status));
        const buildId=String(created.buildId||"");
        if(!buildId)throw new Error("Сервер не вернул номер сборки.");
        answerText="Принял! Создаю настоящий Minecraft-мод для Java 1.21.1 (NeoForge). Сборка запущена. ID: "+buildId;
        const queued:Message={id:Date.now()+1,role:"assistant",content:answerText,created_at:new Date().toISOString()};
        const withQueued=[...pending,queued];setMessages(withQueued);setMessageStore(p=>({...p,[id!]:withQueued}));
        let finished=false;
        for(let attempt=0;attempt<120;attempt++){
          await new Promise(resolve=>window.setTimeout(resolve,8000));
          const check=await fetch(API_BASE+"/api/mod-status?buildId="+encodeURIComponent(buildId));
          const state=await check.json().catch(()=>({}));
          if(!check.ok)throw new Error(state.error||"Не удалось проверить статус сборки.");
          if(state.status==="completed"&&state.downloadUrl){
            answerText="Готово! Мод собран. СКАЧАТЬ_JAR: "+state.downloadUrl;
            finished=true;break;
          }
          if(state.status==="failed")throw new Error((state.error||"Сборка не удалась.")+" Журнал: "+(state.actionsUrl||created.actionsUrl||""));
        }
        if(!finished)throw new Error("Сборка ещё выполняется. Открой GitHub Actions: "+(created.actionsUrl||"https://github.com/fedsf3s/TuuuxWorld/actions"));
      }else{
        const response=await fetch(API_BASE+"/api/guest-chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:selectedModel,messages:pending.map(m=>({role:m.role,content:m.content}))})});
        const payload=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(payload.detail||payload.error?.message||payload.error||("Ошибка сервера "+response.status));
        answerText=payload.content||"Не удалось получить ответ.";
      }
      const answer:Message={id:Date.now()+2,role:"assistant",content:answerText,created_at:new Date().toISOString()};
      const next=[...pending,answer];setMessages(next);setMessageStore(p=>({...p,[id!]:next}));
    }catch(e){
      setError(e instanceof Error?e.message:"Не удалось подключиться к ИИ-серверу.");
    }finally{setBusy(false);}
  };
  const rename=(c:Chat)=>{const title=prompt("Новое название чата",c.title);if(!title?.trim())return;setChats(p=>p.map(x=>x.id===c.id?{...x,title:title.trim()}:x));};
  const remove=(c:Chat)=>{if(!confirm(`Удалить чат «${c.title}»?`))return;setChats(p=>p.filter(x=>x.id!==c.id));setMessageStore(p=>{const n={...p};delete n[c.id];return n;});if(active===c.id){setActive(null);setMessages([]);}};
  return <div className={dark?"app dark":"app light"}>
    <aside className={`sidebar ${sidebar?"":"collapsed"}`}>
      <div className="brand"><div className="brandmark">T</div><div><b>Tuuux AI</b><small>CREATIVE INTELLIGENCE</small></div><button className="iconbtn mobileclose" onClick={()=>setSidebar(false)}><X size={18}/></button></div>
      <button className="newchat" onClick={newChat}><Plus size={17}/> Новый чат</button>
      <div className="navlabel">РАБОЧЕЕ ПРОСТРАНСТВО</div>
      <button className={`navitem ${section==="chat"?"selected":""}`} onClick={()=>setSection("chat")}><MessageSquare size={17}/> Чат</button>
      <button className={`navitem ${section==="minecraft"?"selected":""}`} onClick={()=>setSection("minecraft")}><Hammer size={17}/> Minecraft Studio</button>
      <button className={`navitem ${section==="download"?"selected":""}`} onClick={()=>setSection("download")}><Download size={17}/> Скачать приложение</button>
      <button className={`navitem ${section==="video"?"selected":""}`} onClick={()=>{setSection("video");setVideoError("");}}><Video size={17}/> Анализ видео</button>
      <button className={`navitem ${section==="universe"?"selected":""}`} onClick={()=>setSection("universe")}><Clapperboard size={17}/> Моя вселенная</button>
      <div className="historyhead"><span>ИСТОРИЯ</span><span>{chats.length}</span></div>
      <div className="history">{chats.map(c=><div key={c.id} className={`historyrow ${active===c.id?"active":""}`}><button onClick={()=>choose(c.id)}><MessageSquare size={15}/><span>{c.title}</span></button><div className="rowactions"><button title="Переименовать" onClick={()=>rename(c)}><Pencil size={13}/></button><button title="Удалить" onClick={()=>remove(c)}><Trash2 size={13}/></button></div></div>)}
        {!chats.length&&<p className="muted tiny">Твои чаты появятся здесь</p>}</div>
      <div className="sidebarbottom"><button className="navitem" onClick={()=>setSection("settings")}><Settings size={17}/> Настройки</button><button className="navitem" onClick={()=>setDark(!dark)}>{dark?<Sun size={17}/>:<Moon size={17}/>} {dark?"Светлая тема":"Тёмная тема"}</button>
        <div className="profile"><div className="avatar">T</div><div className="profiletext"><b>Гостевой режим</b><small>Без регистрации</small></div></div>
      </div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="iconbtn menu" onClick={()=>setSidebar(!sidebar)}><Menu size={19}/></button><div className="crumb">Tuuux AI <span>/</span> {section==="chat"?"Чат":section==="minecraft"?"Minecraft Studio":section==="download"?"Скачать приложение":section==="video"?"Анализ видео":section==="universe"?"Моя вселенная":"Настройки"}</div><div className="topright"><span className="online"><i/> ГОСТЕВОЙ РЕЖИМ</span><button className="iconbtn" onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button></div></header>
      {section==="chat"?<><div className="chatbody">
        {messages.length===0?<div className="welcome"><div className="tuuxavatar"><div className="hair">✦</div><div className="face"><span>◉</span><span>◉</span></div><div className="shirt">T</div></div><div className="eyebrow"><Sparkles size={14}/> ТВОЯ ИИ-СТУДИЯ</div><h1>Привет! Я <span>TUUX</span>.</h1><p className="welcomelead">Твой помощник в идеях, творчестве и Minecraft-разработке.</p><div className="suggestions"><button onClick={()=>setDraft("Помоги придумать сюжет для Minecraft-сериала") }><Clapperboard/>Придумать сюжет<span>Создадим свою вселенную</span></button><button onClick={()=>setDraft("Помоги создать мод для Minecraft Java") }><Hammer/>Создать Minecraft-мод<span>Java или Bedrock</span></button><button onClick={()=>setDraft("Объясни, как работает локальный ИИ через Ollama") }><Bot/>Настроить ИИ<span>Локальные модели и инструменты</span></button></div></div>:<div className="messages">{messages.map(m=><div className={`message ${m.role}`} key={m.id}><div className="msgavatar">{m.role==="assistant"?"T":"Я"}</div><div className="msgcontent"><div className="msgrole">{m.role==="assistant"?"TUUX":"Ты"}</div><div className="msgtext">{m.content.startsWith("Готово! Мод собран. СКАЧАТЬ_JAR: ")?<>Готово! Мод собран. <a href={m.content.slice("Готово! Мод собран. СКАЧАТЬ_JAR: ".length)} target="_blank" rel="noreferrer">Скачать готовый .jar ↓</a></>:m.content}</div></div></div>)}{busy&&<div className="message assistant"><div className="msgavatar">T</div><div className="msgcontent"><div className="msgrole">TUUX</div><div className="typing"><i/><i/><i/></div></div></div>}<div ref={end}/></div>}
      </div><div className="composerwrap">{error&&<div className="error">{error}</div>}<div className="composer"><textarea value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}}} placeholder="Напиши TUUX что-нибудь..." rows={1}/><div className="composerfoot"><div className="attachhint"><Paperclip size={15}/> Вложения — скоро</div><button className="sendbtn" disabled={!draft.trim()||busy} onClick={()=>send()}><Send size={17}/></button></div></div><p className="disclaimer">TUUX может ошибаться. Проверяй важную информацию. Гостевой режим · чаты сохраняются в этом браузере.</p></div></>:section==="video"?<div className="modulepage videoPage"><div className="moduleicon"><Video/></div><div className="eyebrow">TUUX AI VISION</div><h1>Анализ видео по кадрам</h1><p>Загрузи видео и задай вопрос. TUUX изучит последовательность кадров и ответит с временными отметками.</p><div className="studioform"><label className="videoUpload"><span>Выбрать видео</span><input type="file" accept="video/*" onChange={e=>{setVideoFile(e.target.files?.[0]||null);setVideoAnswer("");setVideoError("");}}/><small>{videoFile?videoFile.name+" · "+(videoFile.size/1048576).toFixed(1)+" МБ":"MP4, WebM, MOV и другие форматы"}</small></label><label>Что сделать с видео?<textarea value={videoQuestion} onChange={e=>setVideoQuestion(e.target.value)} rows={4}/></label><div className="studioinfo"><b>Обработка:</b> браузер извлечёт до 24 кадров с временными отметками. Максимальный размер — 100 МБ. Между выбранными кадрами могут быть пропуски.</div><button className="studioStart" disabled={!videoFile||!videoQuestion.trim()||videoBusy} onClick={async()=>{if(!videoFile)return;setVideoBusy(true);setVideoError("");setVideoAnswer("");try{if(videoFile.size>100*1024*1024)throw new Error("Видео больше 100 МБ.");const objectUrl=URL.createObjectURL(videoFile);try{const v=document.createElement("video");v.preload="metadata";v.muted=true;v.src=objectUrl;await new Promise<void>((ok,no)=>{v.onloadedmetadata=()=>ok();v.onerror=()=>no(new Error("Браузер не смог открыть видео."));});if(!v.duration||!v.videoWidth)throw new Error("Не удалось прочитать параметры видео.");const n=Math.min(24,Math.max(2,Math.ceil(v.duration/2)));const canvas=document.createElement("canvas");const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Не удалось подготовить кадры.");const scale=Math.min(1,640/Math.max(v.videoWidth,v.videoHeight));canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);const frames=[] as {time:number;data:string}[];for(let i=0;i<n;i++){const time=v.duration*i/(n-1);v.currentTime=time;await new Promise<void>((ok,no)=>{v.onseeked=()=>ok();v.onerror=()=>no(new Error("Ошибка чтения кадра."));});ctx.drawImage(v,0,0,canvas.width,canvas.height);frames.push({time:Number(time.toFixed(2)),data:canvas.toDataURL("image/jpeg",0.65).split(",")[1]});}const res=await fetch(API_BASE+"/api/analyze-video",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:selectedModel,prompt:videoQuestion.trim(),fileName:videoFile.name,duration:v.duration,frames})});const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data.error||data.detail||("Ошибка "+res.status));setVideoAnswer(data.content||"Нет ответа от ИИ.");}finally{URL.revokeObjectURL(objectUrl);}}catch(e){setVideoError(e instanceof Error?e.message:"Не удалось разобрать видео.");}finally{setVideoBusy(false);}}}>{videoBusy?"Изучаю кадры...":"Проанализировать видео"}</button>{videoBusy&&<p className="studiohint">Извлекаю кадры и отправляю их ИИ. Не закрывай страницу.</p>}{videoError&&<div className="error">{videoError}</div>}{videoAnswer&&<div className="videoAnswer"><b>Ответ TUUX</b><pre>{videoAnswer}</pre></div>}<p className="studiohint">Исходный видеофайл не сохраняется на сервере — отправляются выбранные кадры и твой вопрос.</p></div></div>:section==="download"?<div className="modulepage downloadPage"><div className="moduleicon"><Download/></div><div className="eyebrow">TUUX AI DOWNLOADS</div><h1>Скачать Tuuux AI</h1><p>Установи Tuuux AI на компьютер или Android. Сайт продолжит работать в браузере.</p><div className="studioform"><div className="statuscard"><h3>Windows</h3><p>Установщик для компьютера с Windows 10/11.</p><a className="buildlink" href="https://github.com/fedsf3s/TuuuxWorld/releases/download/latest/TuuuxAI-Setup.exe">Скачать Tuuux AI для Windows (.exe) ↓</a></div><div className="statuscard"><h3>Android</h3><p>Установочный файл для телефонов и планшетов Android. Разреши установку приложений из браузера, если телефон спросит.</p><a className="buildlink" href="https://github.com/fedsf3s/TuuuxWorld/releases/download/latest/TuuuxAI-Android.apk">Скачать Tuuux AI для Android (.apk) ↓</a></div><div className="statuscard"><h3>iPhone и iPad</h3><p>Открой сайт в Safari, нажми «Поделиться», затем «На экран Домой».</p><a className="buildlink" href="https://fedsf3s.github.io/TuuuxWorld/">Открыть сайт Tuuux AI ↗</a></div><p className="studiohint">Если кнопка скачивания пока не работает, дождись первой успешной сборки в GitHub Actions.</p></div></div>:<div className="modulepage"><div className="moduleicon">{section==="minecraft"?<Hammer/>:section==="universe"?<Clapperboard/>:<Settings/>}</div><div className="eyebrow">TUUX AI STUDIO</div><h1>{section==="minecraft"?"Minecraft Studio":section==="universe"?"Моя вселенная":"Настройки"}</h1><p>{section==="minecraft"?"Отдельные инструменты для Java Edition и Bedrock Edition.":section==="universe"?"Создавай сезоны, персонажей, сценарии, загадки и концовки.":"Управление аккаунтом и локальной ИИ-моделью."}</p>
        {section==="settings"?<div className="statuscard modelSettings"><h3>Модель ИИ</h3><p>Выбери, какая модель будет отвечать в чате и разделах с анализом.</p><div className="studiochoices"><button className={selectedModel==="tuux"?"chosen":""} onClick={()=>setSelectedModel("tuux")}>TUUX · быстрая</button><button className={selectedModel==="rtp"?"chosen":""} onClick={()=>setSelectedModel("rtp")}>RTP · мощнее</button></div><p>Активная модель: <b>{selectedModel==="tuux"?"TUUX (Gemini 3.5 Flash-Lite)":"RTP (Gemini 3.5 Flash)"}</b></p><button className="studioStart" onClick={checkConnection} disabled={connectionBusy}>{connectionBusy?"Проверяю...":"Проверить подключение"}</button><p>Статус: <b>{connectionState}</b></p><p>История: <b>сохраняется в браузере на этом устройстве</b></p></div>:section==="minecraft"?<div className="studioform">
          <div className="studiochoices"><button className={studioKind==="story"?"chosen":""} onClick={()=>setStudioKind("story")}>Сюжетный мод</button><button className={studioKind==="npc"?"chosen":""} onClick={()=>setStudioKind("npc")}>NPC и диалоги</button><button className={studioKind==="tool"?"chosen":""} onClick={()=>setStudioKind("tool")}>Редактор историй</button></div>
          <label>Название проекта<input value={studioName} onChange={e=>setStudioName(e.target.value)} placeholder="Например, Старый дом"/></label>
          <label>Что должен делать мод?<textarea value={studioDescription} onChange={e=>setStudioDescription(e.target.value)} placeholder="Опиши NPC, скины, диалоги, квесты и нужные команды..." rows={5}/></label>
          <div className="studioinfo"><b>Платформа:</b> Minecraft Java · NeoForge 1.21.1 · Java 21</div>
          <button className="studioStart" disabled={!studioDescription.trim()||modBusy} onClick={async()=>{setModBusy(true);setModError("");setModDownloadUrl("");setModBuildId("");setModStatus("TUUX проектирует мод для Minecraft 1.21.1...");try{const start=await fetch(API_BASE+"/api/create-mod",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:selectedModel,name:studioName.trim()||"Новый мод",kind:studioKind,description:studioDescription.trim()})});const created=await start.json().catch(()=>({}));if(!start.ok)throw new Error(created.error||("Не удалось запустить сборку: "+start.status));const id=String(created.buildId||"");if(!id)throw new Error("Сервер не вернул номер сборки.");setModBuildId(id);setModStatus("Исходники готовы. GitHub собирает настоящий .jar...");let completed=false;for(let i=0;i<120;i++){await new Promise(resolve=>window.setTimeout(resolve,8000));const check=await fetch(API_BASE+"/api/mod-status?buildId="+encodeURIComponent(id));const state=await check.json().catch(()=>({}));if(!check.ok)throw new Error(state.error||"Не удалось проверить сборку.");if(state.status==="completed"&&state.downloadUrl){setModDownloadUrl(state.downloadUrl);setModStatus("Мод собран! Можно скачивать.");completed=true;break;}if(state.status==="failed")throw new Error(state.error||"GitHub не смог собрать мод. Открой журнал сборки.");setModStatus(state.status==="queued"?"Задача в очереди GitHub...":"Компилирую мод... Это может занять несколько минут.");}if(!completed)throw new Error("Сборка ещё не завершилась. Открой историю сборок GitHub Actions и проверь задачу по ID "+id+"."); }catch(e){setModError(e instanceof Error?e.message:"Не удалось создать мод.");setModStatus("");}finally{setModBusy(false);}}}><Hammer size={17}/> {modBusy?"Создаю и собираю .jar...":"Создать и скачать .jar"}</button>
          {modStatus&&<div className="studioinfo">{modStatus}{modBuildId&&<div><small>ID сборки: {modBuildId}</small></div>}</div>}{modError&&<div className="error">{modError} <a href="https://github.com/fedsf3s/TuuuxWorld/actions/workflows/build-generated-mod.yml" target="_blank" rel="noreferrer">Журнал сборок ↗</a></div>}{modDownloadUrl&&<a className="buildlink" href={modDownloadUrl}>Скачать готовый Minecraft-мод (.jar) ↓</a>}
          <a className="buildlink" href="https://github.com/fedsf3s/TuuuxWorld/actions/workflows/build-generated-mod.yml" target="_blank" rel="noreferrer">История сборок .jar в GitHub Actions ↗</a><p className="studiohint">TUUX генерирует исходники, а отдельный сервер сборки проверяет компиляцию на NeoForge 1.21.1 и выдаёт готовый .jar.</p>
        </div>:<div className="roadmap"><div><b>Сюжет и сценарии</b><span>Создавай персонажей, диалоги и квесты через чат TUUX.</span></div><div><b>Герои и злодеи</b><span>Опиши персонажа в чате — TUUX поможет подготовить его.</span></div><div><b>Карты эпизодов</b><span>Генерация структуры сюжета доступна через чат.</span></div></div>}
      </div>}
    </main>
  </div>;
}
