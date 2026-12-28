import Head from 'next/head'
import Link from 'next/link'
import {useState,useEffect,useRef} from 'react'
import {Bot,Send,Settings2,LoaderCircle,BadgeCheck,RefreshCw,MessageSquare,Info,ArrowUpRight} from 'lucide-react'
import Illustration from '../ui/Illustration'

export default function Home(){
  const [bot,setBot]=useState(undefined)
  const [error,setError]=useState('')
  const [items,update]=useState([])
  const [draft,write]=useState('')
  const [busy,wait]=useState(false)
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
  },[items,busy])
  async function send(message){
    const text=message.trim()
    if(!text || !bot || lock.current) return
    lock.current=true
    wait(true)
    write('')
    setError('')
    update(old=>[...old,{self:true,text}])
    try{
      const response=await fetch('/api/chat',{method:'POST',credentials:'omit',
        headers:{'Content-Type':'application/json','X-Teledeck':'1'},
        body:JSON.stringify({text,version:bot.version})})
      const data=await response.json()
      if(!response.ok){
        if([400,409,429].includes(response.status)) write(text)
        setError(data.error || 'The chat service is busy.')
        return
      }
      if(data.replies.length) update(old=>[...old,...data.replies.map(text=>({text}))])
      else update(old=>[...old,{note:true,text:'Sent to Telegram. No matching reply arrived in time.'}])
    }catch{ setError('Connection lost. Your message may already have been sent.') }
    finally{
      lock.current=false
      wait(false)
      input.current?.focus()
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
          <div className="notice"><Info/><p>Messages go through the owner’s Telegram account. The owner and bot can read them. Other visitors share the same bot conversation. Avoid sharing private information.</p></div>
          <div className="messages" ref={log} role="log" aria-live="polite">
            {!items.length && <div className="welcome">
              <Illustration/>
              <h2>Chat with {bot.name}</h2><p>Type a message or send the start command.</p>
              <button onClick={()=>send('/start')}><MessageSquare/>/start<ArrowUpRight/></button>
            </div>}
            {items.map((m,index)=><div key={index} className={m.note?'sentNote':m.self?'bubble mine':'bubble'}>{m.text}</div>)}
            {busy && <div className="typing"><LoaderCircle className="spin"/>Waiting for the bot…</div>}
          </div>
          {error && <p role="alert">{error}</p>}
          <form className="composer" onSubmit={e=>{e.preventDefault();send(draft)}}>
            <textarea ref={input} rows={2} placeholder="Write a message…" aria-label="Message" maxLength={1000}
              value={draft} onChange={e=>write(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();send(draft)}}}/>
            <button aria-label="Send message" type="submit" disabled={busy || !draft.trim()} className="primary"><Send/></button>
          </form>
        </section>
        <p className="chatFooter">Text only · Reloading clears the messages on this screen.</p>
      </>}
    </main>
  </>
}
