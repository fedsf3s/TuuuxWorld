import { useEffect, useRef, useState } from "react";
import { Plus, MessageSquare, Settings, Sun, Moon, Send, Sparkles, Menu, X, Pencil, Trash2, Bot, Hammer, Clapperboard, Paperclip } from "lucide-react";

type Chat = {id:number; title:string; created_at:string; updated_at:string};
type Message = {id:number; role:"user"|"assistant"; content:string; created_at:string};
const STORAGE_KEY = "tuuux_guest_chats_v1";
const API_BASE = ((import.meta as any).env?.VITE_API_URL || "").replace(/\/$/, "");
type StoredData = {chats:Chat[]; messages:Record<number,Message[]>};
export default function App(){
  const [chats,setChats]=useState<Chat[]>([]), [active,setActive]=useState<number|null>(null), [messages,setMessages]=useState<Message[]>([]);
  const [draft,setDraft]=useState(""), [busy,setBusy]=useState(false), [dark,setDark]=useState(true), [sidebar,setSidebar]=useState(true), [section,setSection]=useState("chat"), [error,setError]=useState("");
  const [messageStore,setMessageStore]=useState<Record<number,Message[]>>({});
  const [storageReady,setStorageReady]=useState(false);
  const end=useRef<HTMLDivElement>(null);
  useEffect(()=>{try{const raw=localStorage.getItem(STORAGE_KEY);if(raw){const saved=JSON.parse(raw) as StoredData;setChats(saved.chats||[]);setMessageStore(saved.messages||{});const first=saved.chats?.[0];if(first){setActive(first.id);setMessages(saved.messages?.[first.id]||[]);}}}catch{localStorage.removeItem(STORAGE_KEY);}finally{setStorageReady(true);}},[]);
  useEffect(()=>{end.current?.scrollIntoView({behavior:"smooth"});},[messages,busy]);
  useEffect(()=>{if(storageReady)localStorage.setItem(STORAGE_KEY,JSON.stringify({chats,messages:messageStore}));},[chats,messageStore,storageReady]);
  const choose=(id:number)=>{setActive(id);setMessages(messageStore[id]||[]);setSection("chat");setError("");};
  const newChat=()=>{const id=Date.now();const c:Chat={id,title:"Новый чат",created_at:new Date().toISOString(),updated_at:new Date().toISOString()};setChats(p=>[c,...p]);setMessageStore(p=>({...p,[id]:[]}));setActive(id);setMessages([]);setSection("chat");setError("");};
  const send=async()=>{if(!draft.trim()||busy)return;let id=active;if(!id){id=Date.now();const c:Chat={id,title:draft.trim().slice(0,40),created_at:new Date().toISOString(),updated_at:new Date().toISOString()};setChats(p=>[c,...p]);setActive(id);}
    const text=draft.trim();setDraft("");setBusy(true);setError("");const now=new Date().toISOString();const userMsg:Message={id:Date.now(),role:"user",content:text,created_at:now};const prior=(messageStore[id]||messages).filter(m=>!m.content.startsWith("Я сохранил твоё сообщение"));const pending=[...prior,userMsg];setMessages(pending);setMessageStore(p=>({...p,[id!]:pending}));setChats(p=>p.map(x=>x.id===id?{...x,title:x.title==="Новый чат"?text.slice(0,40):x.title,updated_at:now}:x));
    try{if(!API_BASE)throw new Error("ИИ-сервер ещё не подключён. Нужно завершить публикацию backend.");const response=await fetch(API_BASE+"/api/guest-chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:pending.map(m=>({role:m.role,content:m.content}))})});const payload=await response.json().catch(()=>({}));if(!response.ok)throw new Error(payload.detail||payload.error?.message||payload.error||("Ошибка сервера "+response.status));const answer:Message={id:Date.now()+1,role:"assistant",content:payload.content,created_at:new Date().toISOString()};const next=[...pending,answer];setMessages(next);setMessageStore(p=>({...p,[id!]:next}));}catch(e){setError(e instanceof Error?e.message:"Не удалось подключиться к ИИ-серверу.");}finally{setBusy(false);}
  };
  const rename=(c:Chat)=>{const title=prompt("Новое название чата",c.title);if(!title?.trim())return;setChats(p=>p.map(x=>x.id===c.id?{...x,title:title.trim()}:x));};
  const remove=(c:Chat)=>{if(!confirm(`Удалить чат «${c.title}»?`))return;setChats(p=>p.filter(x=>x.id!==c.id));setMessageStore(p=>{const n={...p};delete n[c.id];return n;});if(active===c.id){setActive(null);setMessages([]);}};
  return <div className={dark?"app dark":"app light"}>
    <aside className={`sidebar ${sidebar?"":"collapsed"}`}>
      <div className="brand"><div className="brandmark">T</div><div><b>Tuuux AI</b><small>CREATIVE INTELLIGENCE</small></div><button className="iconbtn mobileclose" onClick={()=>setSidebar(false)}><X size={18}/></button></div>
      <button className="newchat" onClick={newChat}><Plus size={17}/> Новый чат</button>
      <div className="navlabel">РАБОЧЕЕ ПРОСТРАНСТВО</div>
      <button className={`navitem ${section==="chat"?"selected":""}`} onClick={()=>setSection("chat")}><MessageSquare size={17}/> Чат</button>
      <button className={`navitem ${section==="minecraft"?"selected":""}`} onClick={()=>setSection("minecraft")}><Hammer size={17}/> Minecraft Studio <span className="soon">SOON</span></button>
      <button className={`navitem ${section==="universe"?"selected":""}`} onClick={()=>setSection("universe")}><Clapperboard size={17}/> Моя вселенная <span className="soon">SOON</span></button>
      <div className="historyhead"><span>ИСТОРИЯ</span><span>{chats.length}</span></div>
      <div className="history">{chats.map(c=><div key={c.id} className={`historyrow ${active===c.id?"active":""}`}><button onClick={()=>choose(c.id)}><MessageSquare size={15}/><span>{c.title}</span></button><div className="rowactions"><button title="Переименовать" onClick={()=>rename(c)}><Pencil size={13}/></button><button title="Удалить" onClick={()=>remove(c)}><Trash2 size={13}/></button></div></div>)}
        {!chats.length&&<p className="muted tiny">Твои чаты появятся здесь</p>}</div>
      <div className="sidebarbottom"><button className="navitem" onClick={()=>setSection("settings")}><Settings size={17}/> Настройки</button><button className="navitem" onClick={()=>setDark(!dark)}>{dark?<Sun size={17}/>:<Moon size={17}/>} {dark?"Светлая тема":"Тёмная тема"}</button>
        <div className="profile"><div className="avatar">T</div><div className="profiletext"><b>Гостевой режим</b><small>Без регистрации</small></div></div>
      </div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="iconbtn menu" onClick={()=>setSidebar(!sidebar)}><Menu size={19}/></button><div className="crumb">Tuuux AI <span>/</span> {section==="chat"?"Чат":section==="minecraft"?"Minecraft Studio":section==="universe"?"Моя вселенная":"Настройки"}</div><div className="topright"><span className="online"><i/> ГОСТЕВОЙ РЕЖИМ</span><button className="iconbtn" onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button></div></header>
      {section==="chat"?<><div className="chatbody">
        {messages.length===0?<div className="welcome"><div className="tuuxavatar"><div className="hair">✦</div><div className="face"><span>◉</span><span>◉</span></div><div className="shirt">T</div></div><div className="eyebrow"><Sparkles size={14}/> ТВОЯ ИИ-СТУДИЯ</div><h1>Привет! Я <span>TUUX</span>.</h1><p className="welcomelead">Твой помощник в идеях, творчестве и Minecraft-разработке.</p><div className="suggestions"><button onClick={()=>setDraft("Помоги придумать сюжет для Minecraft-сериала") }><Clapperboard/>Придумать сюжет<span>Создадим свою вселенную</span></button><button onClick={()=>setDraft("Помоги создать мод для Minecraft Java") }><Hammer/>Создать Minecraft-мод<span>Java или Bedrock</span></button><button onClick={()=>setDraft("Объясни, как работает локальный ИИ через Ollama") }><Bot/>Настроить ИИ<span>Локальные модели и инструменты</span></button></div></div>:<div className="messages">{messages.map(m=><div className={`message ${m.role}`} key={m.id}><div className="msgavatar">{m.role==="assistant"?"T":"Я"}</div><div className="msgcontent"><div className="msgrole">{m.role==="assistant"?"TUUX":"Ты"}</div><div className="msgtext">{m.content}</div></div></div>)}{busy&&<div className="message assistant"><div className="msgavatar">T</div><div className="msgcontent"><div className="msgrole">TUUX</div><div className="typing"><i/><i/><i/></div></div></div>}<div ref={end}/></div>}
      </div><div className="composerwrap">{error&&<div className="error">{error}</div>}<div className="composer"><textarea value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}}} placeholder="Напиши TUUX что-нибудь..." rows={1}/><div className="composerfoot"><div className="attachhint"><Paperclip size={15}/> Вложения — скоро</div><button className="sendbtn" disabled={!draft.trim()||busy} onClick={send}><Send size={17}/></button></div></div><p className="disclaimer">TUUX может ошибаться. Проверяй важную информацию. Гостевой режим · чаты сохраняются в этом браузере.</p></div></>:<div className="modulepage"><div className="moduleicon">{section==="minecraft"?<Hammer/>:section==="universe"?<Clapperboard/>:<Settings/>}</div><div className="eyebrow">TUUX AI STUDIO</div><h1>{section==="minecraft"?"Minecraft Studio":section==="universe"?"Моя вселенная":"Настройки"}</h1><p>{section==="minecraft"?"Отдельные инструменты для Java Edition и Bedrock Edition.":section==="universe"?"Создавай сезоны, персонажей, сценарии, загадки и концовки.":"Управление аккаунтом и локальной ИИ-моделью."}</p>
        {section==="settings"?<div className="statuscard"><h3>Состояние сервисов</h3><p>Аккаунт: <b>не требуется</b></p><p>История: <b>сохраняется в браузере на этом устройстве</b></p><p>ИИ-сервер: <b>ещё не подключён</b></p></div>:<div className="roadmap"><div><b>{section==="minecraft"?"Java Edition":"Сюжет и сценарии"}</b><span>В разработке · пока не подключено</span></div><div><b>{section==="minecraft"?"Bedrock Edition":"Герои и злодеи"}</b><span>В разработке · пока не подключено</span></div><div><b>{section==="minecraft"?"Генерация проектов":"Карты эпизодов и квесты"}</b><span>В разработке · пока не подключено</span></div></div>}
      </div>}
    </main>
  </div>;
}
