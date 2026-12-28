import {notice} from '../lib/display.mjs'
import Head from 'next/head'
import Link from 'next/link'
import {useState,useEffect,useRef} from 'react'
import {Bot,Send,Settings2,LoaderCircle,BadgeCheck,RefreshCw,MessageSquare,Info,ArrowUpRight,Keyboard,ChevronDown} from 'lucide-react'
import BotButtons from '../ui/BotButtons'
import Illustration from '../ui/Illustration'

export default function Home(){
  const [bot,setBot]=useState(undefined)
  const [error,setError]=useState('')
  const [items,update]=useState([])
  const [draft,write]=useState('')
  const [busy,wait]=useState(false)
  const [keyboard,setKeyboard]=useState(null)
  const [hidden,hide]=useState(false)
  const [commands,setCommands]=useState([])
  const [menu,showMenu]=useState(false)
  const [pending,press]=useState(null)
  const lock=useRef(false)
  const log=useRef(null)
  const input=useRef(null)
  async function check(){
    setError('')
    setBot(undefined)
    try{
      const response=await fetch('/api/chat',{cache:'no-store',credentials:'omit'})
      if(!response.ok) throw Error()
      setBot((await response.json()).bot)
    }catch{
      setBot(null)
      setError('Chat is temporarily unavailable. Please try again.')
    }
  }
  useEffect(()=>{check()},[])
  useEffect(()=>{
    if(log.current) log.current.scrollTop=log.current.scrollHeight
  },[items,busy,hidden,keyboard])
  function applyKeyboard(message){
    if(message && Object.hasOwn(message,'keyboard')){
      setKeyboard(message.keyboard?.rows?.length ? message.keyboard : null)
      hide(false)
    }
  }
  async function send(message,button=null,index=-1){
    const callback=button?.kind==='callback'
    const text=message.trim()
    if((!callback && !text) || !bot || lock.current) return
    lock.current=true
    wait(true)
    press(button)
    showMenu(false)
    setError('')
    if(!callback){
      if(!button) write('')
      update(old=>[...old,{self:true,text}])
    }
    try{
      const action=callback ? {button:button.token} : {text,menu:!items.length || text==='/start'}
      const response=await fetch('/api/chat',{method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json','X-Teledeck':'1'},
        body:JSON.stringify({...action,version:bot.version})})
      const data=await response.json()
      if(!response.ok){
        if(!callback && [400,409,429].includes(response.status)){
          update(old=>old.slice(0,-1))
          if(!button) write(current=>current || text)
        }
        setError(data.error || 'The chat service is busy.')
        return
      }
      if(data.commands) setCommands(data.commands)
      const replies=data.replies.map(item=>typeof item==='string'?{text:item}:item)
      if(!callback && keyboard?.once) setKeyboard(null)
      applyKeyboard(data.edit)
      for(const item of replies) applyKeyboard(item)
      update(old=>{
        const next=[...old]
        if(callback && data.deleted) next[index]={note:true,text:'The bot removed this menu.'}
        else if(callback && data.edit) next[index]=data.edit
        if(data.answer) next.push({note:true,...data.answer})
        if(data.note) next.push({note:true,text:data.note})
        if(!callback && !replies.length) next.push({note:true,text:'Sent to Telegram. No matching reply arrived in time.'})
        return [...next,...replies]
      })
    }catch{setError('Connection lost. Your last action may already have reached the bot.')}
    finally{
      lock.current=false
      wait(false)
      press(null)
      if(!button) input.current?.focus()
    }
  }
  return <>
    <Head><title>{bot ? bot.name+' · ' : ''}Teledeck chat</title></Head>
    <header><div className="top wrap publicTop">
      <Link className="brand" href="/"><span><Bot/></span>Teledeck</Link>
      <Link className="manage" href="/admin"><Settings2/>Admin panel</Link>
    </div></header>
    <main className="wrap visitor">
      {!bot ? <section className="banner offline">
        <div>
          <h1>Bot chat</h1>
          <p>{bot===undefined?'Checking availability…':error || 'Chat is offline. The owner hasn’t enabled a bot yet.'}</p>
          {bot===undefined?<LoaderCircle className="spin"/>:<button className="primary" onClick={check}><RefreshCw/>Check again</button>}
        </div>
        <Illustration/>
      </section> : <>
        <section className="chatbox">
          <div className="chatHead">
            <div className="avatar"><Bot/></div>
            <div className="name"><h2><span>{bot.name}</span>{bot.verified && <BadgeCheck aria-label="Verified"/>}</h2><span>@{bot.username}</span></div>
            <span className="pill"><i/>Enabled</span>
          </div>
          <div className="notice"><Info/><p>{bot.info && <strong className="botInfo">{bot.info}</strong>}{notice(bot.compact)}</p></div>
          <div className="messages" ref={log} role="log" aria-live="polite">
            {!items.length && <div className="welcome">
              <Illustration/>
              <h2>Chat with {bot.name}</h2><p>{bot.welcome || (bot.hideStart?'Type a message to begin.':'Type a message or send the start command.')}</p>
              {!bot.hideStart && <button onClick={()=>send('/start')}><MessageSquare/>/start<ArrowUpRight/></button>}
            </div>}
            {items.map((m,index)=>!m.text && !m.inline?.length && !m.href ? null : m.note ?
              <div key={index} role={m.alert?'alert':'status'} className="sentNote">
                {m.text}
                {m.href && <a href={m.href} target="_blank" rel="noopener noreferrer nofollow">Open link <ArrowUpRight/></a>}
              </div> :
              <div key={index} className={m.self?'bubble mine':'botReply'}>
                {m.self?m.text:m.text && <div className="bubble">{m.text}</div>}
                {!!m.inline?.length && <BotButtons rows={m.inline} busy={busy} pending={pending}
                  onPress={button=>send('',button,index)}/>}
              </div>)}
            {busy && <div className="typing"><LoaderCircle className="spin"/>Waiting for the bot…</div>}
          </div>
          {error && <p role="alert">{error}</p>}
          {(keyboard || commands.length>0) && <div className="replyKeys">
            {commands.length>0 && <button type="button" className="keyboardToggle" aria-expanded={menu}
              onClick={()=>showMenu(!menu)}><MessageSquare/>Commands<ChevronDown/></button>}
            {keyboard && <button className="keyboardToggle" type="button" aria-expanded={!menu && !hidden}
              onClick={()=>{ hide(menu?false:!hidden); showMenu(false) }}>
              <Keyboard/>{hidden || menu?'Show bot keyboard':'Bot keyboard'}<ChevronDown/>
            </button>}
            {menu && <div className="buttonRows commands">
              {commands.map(cmd=><button type="button" key={cmd.label} disabled={busy}
                onClick={()=>send(cmd.label,cmd)}><strong>{cmd.label}</strong><span>{cmd.description}</span></button>)}
            </div>}
            {!menu && keyboard && !hidden && <BotButtons rows={keyboard.rows} busy={busy} pending={pending}
              onPress={button=>send(button.label,button)}/>}
          </div>}
          <form className="composer" onSubmit={e=>{e.preventDefault();send(draft)}}>
            <textarea ref={input} rows={2} placeholder={keyboard?.placeholder || "Write a message…"} aria-label="Message" maxLength={1000}
              value={draft} onChange={e=>write(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();send(draft)}}}/>
            <button aria-label="Send message" type="submit" disabled={busy || !draft.trim()} className="primary"><Send/></button>
          </form>
        </section>
        <p className="chatFooter">Reloading clears the conversation and buttons on this screen.</p>
      </>}
    </main>
  </>
}
