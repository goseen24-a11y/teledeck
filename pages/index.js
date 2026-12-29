import Head from 'next/head'
import Link from 'next/link'
import {useState,useEffect,useRef} from 'react'
import {Send,Settings2,LoaderCircle,RefreshCw,MessageSquare,ArrowUpRight,Keyboard,ChevronDown,ImagePlus,X} from 'lucide-react'
import Photo from '../ui/Photo'
import {maxPhotoBytes,photoHint,photoTypes} from '../lib/photo-limits.mjs'
import BotButtons from '../ui/BotButtons'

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
  const [photo,attach]=useState(null)
  const picker=useRef(null)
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
  },[items,busy,hidden,keyboard,photo,menu])
  function choosePhoto(file){
    if(!file || lock.current) return
    setError('')
    if(!file.size || file.size>maxPhotoBytes || !photoTypes.includes(file.type)){
      setError(photoHint)
      return
    }
    attach(file)
    showMenu(false)
    if(keyboard) hide(true)
  }
  function applyKeyboard(message){
    if(message && Object.hasOwn(message,'keyboard')){
      setKeyboard(message.keyboard?.rows?.length ? message.keyboard : null)
      hide(false)
    }
  }
  async function send(message,button=null,index=-1){
    const callback=button?.kind==='callback'
    const file=button ? null : photo
    const text=message.trim()
    if((!callback && !text && !file) || !bot || lock.current) return
    lock.current=true
    wait(true)
    press(button)
    showMenu(false)
    setError('')
    if(!callback){
      if(!button){write('');attach(null)}
      update(old=>[...old,{self:true,text,photo:file}])
    }
    try{
      const action=callback ? {button:button.token} : {text,menu:!items.length || text==='/start'}
      const headers={'X-Teledeck':'1'}
      let body
      if(file){
        body=new FormData()
        body.set('version',bot.version)
        body.set('menu',String(action.menu))
        body.set('text',text)
        body.set('photo',file,'photo')
      }else{
        headers['Content-Type']='application/json'
        body=JSON.stringify({...action,version:bot.version})
      }
      const response=await fetch(file?'/api/chat/photo':'/api/chat',{
        method:'POST',credentials:'same-origin',headers,body})
      const data=await response.json().catch(()=>({}))
      if(!response.ok){
        if(!callback && [400,403,409,413,429].includes(response.status)){
          update(old=>old.slice(0,-1))
          if(!button) write(current=>current || text)
          if(file) attach(file)
        }
        setError(data.error || (response.status===413 ? photoHint : 'The chat service is busy.'))
        return
      }
      if(data.commands) setCommands(data.commands)
      const replies=data.replies.map(item=>typeof item==='string'?{text:item}:item)
      if(!callback && keyboard?.once) setKeyboard(null)
      applyKeyboard(data.edit)
      for(const item of replies) applyKeyboard(item)
      update(old=>{
        const next=[...old]
        if(callback && data.deleted) next[index]={note:true,text:'This menu was removed.'}
        else if(callback && data.edit) next[index]=data.edit
        if(data.answer) next.push({note:true,...data.answer})
        if(data.note) next.push({note:true,text:data.note})
        if(!callback && !replies.length) next.push({note:true,text:'No reply received in time.'})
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
    <Head><title>Chat</title></Head>
    <main className="wrap visitor">
      <div className="publicTop">
        <h1>Chat</h1>
        <Link className="manage" href="/admin"><Settings2/>Admin panel</Link>
      </div>
      {!bot ? <section className="chatbox offline">
        {bot===undefined ? <LoaderCircle aria-label="Loading chat" className="spin"/> : <>
          <p>{error || 'Chat is offline.'}</p>
          <button className="primary" onClick={check}><RefreshCw/>Check again</button>
        </>}
      </section> : <>
        <section className="chatbox">
          <div className="messages" ref={log} role="log" aria-live="polite">
            {!items.length && !photo && (bot.welcome || !bot.hideStart) && <div className="welcome">
              {bot.welcome && <p>{bot.welcome}</p>}
              {!bot.hideStart && <button className="primary" onClick={()=>send('/start')}>Start chat<ArrowUpRight/></button>}
            </div>}
            {items.map((m,index)=>!m.text && !m.photo && !m.inline?.length && !m.href ? null : m.note ?
              <div key={index} role={m.alert?'alert':'status'} className="sentNote">
                {m.text}
                {m.href && <a href={m.href} target="_blank" rel="noopener noreferrer nofollow">Open link <ArrowUpRight/></a>}
              </div> :
              <div key={index} className={m.self?(m.photo?'bubble mine photoBubble':'bubble mine'):'botReply'}>
                {m.photo && <Photo file={m.photo}/>}
                {m.self?m.text:m.text && <div className="bubble">{m.text}</div>}
                {!!m.inline?.length && <BotButtons rows={m.inline} busy={busy} pending={pending}
                  onPress={button=>send('',button,index)}/>}
              </div>)}
            {busy && <div className="typing"><LoaderCircle className="spin"/>Waiting for reply…</div>}
          </div>
          {error && <p role="alert">{error}</p>}
          {(keyboard || commands.length>0) && <div className="replyKeys">
            {commands.length>0 && <button type="button" className="keyboardToggle" aria-expanded={menu}
              onClick={()=>showMenu(!menu)}><MessageSquare/>Commands<ChevronDown/></button>}
            {keyboard && <button className="keyboardToggle" type="button" aria-expanded={!menu && !hidden}
              onClick={()=>{ hide(menu?false:!hidden); showMenu(false) }}>
              <Keyboard/>{hidden || menu?'Show keyboard':'Keyboard'}<ChevronDown/>
            </button>}
            {menu && <div className="buttonRows commands">
              {commands.map(cmd=><button type="button" key={cmd.label} disabled={busy}
                onClick={()=>send(cmd.label,cmd)}><strong>{cmd.label}</strong><span>{cmd.description}</span></button>)}
            </div>}
            {!menu && keyboard && !hidden && <BotButtons rows={keyboard.rows} busy={busy} pending={pending}
              onPress={button=>send(button.label,button)}/>}
          </div>}
          <form className="composer" onSubmit={e=>{e.preventDefault();send(draft)}}>
            <input ref={picker} hidden type="file" accept={photoTypes.join(',')} aria-label="Photo file"
              onChange={e=>{choosePhoto(e.target.files?.[0]);e.target.value=''}}/>
            {photo && <div className="attachment">
              <Photo file={photo} preview/>
              <button type="button" aria-label="Remove photo" onClick={()=>{attach(null);setError('')}}><X/></button>
            </div>}
            <button className="pickPhoto" type="button" aria-label={photo?'Replace photo':'Attach photo'}
              title={photoHint} disabled={busy} onClick={()=>picker.current?.click()}><ImagePlus/></button>
            <textarea ref={input} rows={2} placeholder={photo?'Add a caption…':keyboard?.placeholder || "Write a message…"} aria-label="Message" maxLength={1000}
              value={draft} onChange={e=>write(e.target.value)}
              onPaste={e=>{
                const image=e.clipboardData.files?.[0]
                if(image && !busy){e.preventDefault();choosePhoto(image)}
              }}
              onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();send(draft)}}}/>
            <button aria-label={photo?'Send photo':'Send message'} type="submit" disabled={busy || (!photo && !draft.trim())} className="primary"><Send/></button>
          </form>
        </section>
      </>}
      <div className="chatFooter"><Link href="/privacy" target="_blank" rel="noopener noreferrer">Privacy</Link></div>
    </main>
  </>
}
