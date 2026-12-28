import { useEffect, useRef, useState } from "react";
import { Plus, MessageSquare, FolderKanban, Settings, Sun, Moon, Send, Sparkles, Menu, X, LogIn, LogOut, Pencil, Trash2, Bot, Hammer, Clapperboard, Film, Paperclip, ChevronDown } from "lucide-react";

type User = {id:number; name:string; email:string; picture?:string|null};
type Chat = {id:number; title:string; created_at:string; updated_at:string};
type Message = {id:number; role:"user"|"assistant"; content:string; created_at:string};
type Status = {google_oauth_configured:boolean; ai_provider:string; ollama_model:string; modules:Record<string,string>};
const api = async (url:string, init:RequestInit={}) => {
  const r = await fetch(url,{...init,credentials:"include",headers:{"Content-Type":"application/json",...(init.headers||{})}});
  if (!r.ok) { const j=await r.json().catch(()=>({})); throw new Error(j.detail || `Ошибка ${r.status}`); }
  return r.status===204?null:r.json();
};
export default function App(){
  const [user,setUser]=useState<User|null>(null), [chats,setChats]=useState<Chat[]>([]), [active,setActive]=useState<number|null>(null), [messages,setMessages]=useState<Message[]>([]);
  const [draft,setDraft]=useState(""), [busy,setBusy]=useState(false), [dark,setDark]=useState(true), [sidebar,setSidebar]=useState(true), [section,setSection]=useState("chat"), [status,setStatus]=useState<Status|null>(null), [error,setError]=useState("");
  const end=useRef<HTMLDivElement>(null);
  const refresh=async()=>{try{const me=await api("/api/me");setUser(me);const c=await api("/api/chats");setChats(c);setStatus(await api("/api/status"));if(c.length&&!active){setActive(c[0].id);setMessages(await api(`/api/chats/${c[0].id}/messages`));}}catch{setUser(null);}};
  useEffect(()=>{refresh();},[]);
  useEffect(()=>{end.current?.scrollIntoView({behavior:"smooth"});},[messages,busy]);
  const choose=async(id:number)=>{setActive(id);setSection("chat");setError("");try{setMessages(await api(`/api/chats/${id}/messages`));}catch(e){setError(String(e));}};
  const newChat=async()=>{if(!user){setError("Сначала войдите через Google.");return;}try{const c=await api("/api/chats",{method:"POST",body:JSON.stringify({title:"Новый чат"})});setChats(p=>[c,...p]);setActive(c.id);setMessages([]);setSection("chat");}catch(e){setError(String(e));}};
  const send=async()=>{if(!draft.trim()||busy)return;if(!user){setError("Войдите через Google, чтобы сохранять переписки.");return;}let id=active;if(!id){const c=await api("/api/chats",{method:"POST",body:JSON.stringify({title:draft.trim().slice(0,40)})});id=c.id;setActive(id);setChats(p=>[c,...p]);}
    const text=draft.trim();setDraft("");setBusy(true);setError("");const optimistic:Message={id:Date.now(),role:"user",content:text,created_at:new Date().toISOString()};setMessages(p=>[...p,optimistic]);
    try{const result=await api(`/api/chats/${id}/messages`,{method:"POST",body:JSON.stringify({content:text})});setMessages(p=>[...p.filter(m=>m.id!==optimistic.id),result.user_message,result.assistant_message]);const list=await api("/api/chats");setChats(list);}catch(e){setError(String(e));}finally{setBusy(false);}
  };
  const rename=async(c:Chat)=>{const title=prompt("Новое название чата",c.title);if(!title?.trim())return;try{const updated=await api(`/api/chats/${c.id}`,{method:"PATCH",body:JSON.stringify({title})});setChats(p=>p.map(x=>x.id===c.id?updated:x));}catch(e){setError(String(e));}};
  const remove=async(c:Chat)=>{if(!confirm(`Удалить чат «${c.title}»?`))return;try{await api(`/api/chats/${c.id}`,{method:"DELETE"});setChats(p=>p.filter(x=>x.id!==c.id));if(active===c.id){setActive(null);setMessages([]);}}catch(e){setError(String(e));}};
  const logout=async()=>{await api("/auth/logout",{method:"POST"});setUser(null);setChats([]);setActive(null);setMessages([]);};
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
        {user?<div className="profile">{user.picture?<img src={user.picture}/>:<div className="avatar">{user.name[0]}</div>}<div className="profiletext"><b>{user.name}</b><small>{user.email}</small></div><button className="iconbtn" title="Выйти" onClick={logout}><LogOut size={16}/></button></div>:<button className="loginbtn" onClick={()=>location.href="/auth/google"}><LogIn size={17}/> Войти через Google</button>}
      </div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="iconbtn menu" onClick={()=>setSidebar(!sidebar)}><Menu size={19}/></button><div className="crumb">Tuuux AI <span>/</span> {section==="chat"?"Чат":section==="minecraft"?"Minecraft Studio":section==="universe"?"Моя вселенная":"Настройки"}</div><div className="topright"><span className="online"><i/> LOCAL AI</span><button className="iconbtn" onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button></div></header>
      {section==="chat"?<><div className="chatbody">
        {messages.length===0?<div className="welcome"><div className="tuuxavatar"><div className="hair">✦</div><div className="face"><span>◉</span><span>◉</span></div><div className="shirt">T</div></div><div className="eyebrow"><Sparkles size={14}/> ТВОЯ ИИ-СТУДИЯ</div><h1>Привет! Я <span>TUUX</span>.</h1><p className="welcomelead">Твой помощник в идеях, творчестве и Minecraft-разработке.</p><div className="suggestions"><button onClick={()=>setDraft("Помоги придумать сюжет для Minecraft-сериала") }><Clapperboard/>Придумать сюжет<span>Создадим свою вселенную</span></button><button onClick={()=>setDraft("Помоги создать мод для Minecraft Java") }><Hammer/>Создать Minecraft-мод<span>Java или Bedrock</span></button><button onClick={()=>setDraft("Объясни, как работает локальный ИИ через Ollama") }><Bot/>Настроить ИИ<span>Локальные модели и инструменты</span></button></div></div>:<div className="messages">{messages.map(m=><div className={`message ${m.role}`} key={m.id}><div className="msgavatar">{m.role==="assistant"?"T":"Я"}</div><div className="msgcontent"><div className="msgrole">{m.role==="assistant"?"TUUX":"Ты"}</div><div className="msgtext">{m.content}</div></div></div>)}{busy&&<div className="message assistant"><div className="msgavatar">T</div><div className="msgcontent"><div className="msgrole">TUUX</div><div className="typing"><i/><i/><i/></div></div></div>}<div ref={end}/></div>}
      </div><div className="composerwrap">{error&&<div className="error">{error}</div>}<div className="composer"><textarea value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}}} placeholder="Напиши TUUX что-нибудь..." rows={1}/><div className="composerfoot"><div className="attachhint"><Paperclip size={15}/> Вложения — скоро</div><button className="sendbtn" disabled={!draft.trim()||busy} onClick={send}><Send size={17}/></button></div></div><p className="disclaimer">TUUX может ошибаться. Проверяй важную информацию. Локальная модель: {status?.ollama_model||"Ollama"}.</p></div></>:<div className="modulepage"><div className="moduleicon">{section==="minecraft"?<Hammer/>:section==="universe"?<Clapperboard/>:<Settings/>}</div><div className="eyebrow">TUUX AI STUDIO</div><h1>{section==="minecraft"?"Minecraft Studio":section==="universe"?"Моя вселенная":"Настройки"}</h1><p>{section==="minecraft"?"Отдельные инструменты для Java Edition и Bedrock Edition.":section==="universe"?"Создавай сезоны, персонажей, сценарии, загадки и концовки.":"Управление аккаунтом и локальной ИИ-моделью."}</p>
        {section==="settings"?<div className="statuscard"><h3>Состояние сервисов</h3><p>Google OAuth: <b>{status?.google_oauth_configured?"Настроен":"Не настроен — нужны credentials"}</b></p><p>ИИ: <b>Ollama / {status?.ollama_model||"qwen2.5:3b"}</b></p><p>База данных: <b>SQLite</b></p></div>:<div className="roadmap"><div><b>{section==="minecraft"?"Java Edition":"Сюжет и сценарии"}</b><span>В разработке · пока не подключено</span></div><div><b>{section==="minecraft"?"Bedrock Edition":"Герои и злодеи"}</b><span>В разработке · пока не подключено</span></div><div><b>{section==="minecraft"?"Генерация проектов":"Карты эпизодов и квесты"}</b><span>В разработке · пока не подключено</span></div></div>}
      </div>}
    </main>
  </div>;
}
