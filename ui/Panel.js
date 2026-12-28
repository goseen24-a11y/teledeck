import {useState,useEffect,useRef} from 'react'
import Head from 'next/head'
import Link from 'next/link'
import {Bot, ArrowUpRight, LayoutGrid, Settings2, List, ShieldCheck, Search,
  RefreshCw, Star, Send, Copy, Check, ChevronDown, LogOut, BadgeCheck, ArrowRight,
  LockKeyhole, LoaderCircle, Clapperboard, Music2, Languages, CloudSun, Gamepad2,
  Newspaper, Bell, Gem, CircleHelp, X} from 'lucide-react'
import AddBot from './AddBot'
import {selectBots,favoriteKey,unavailableReason} from '../lib/core.mjs'
import ChatSettings from './ChatSettings'
import Illustration from './Illustration'

const icons=[Bot,Clapperboard,Music2,Languages,CloudSun,Gamepad2,Newspaper,Bell,Gem]
const labels={login:'Admin sign in',setup:'Connect Telegram',code:'Verify your number',password:'Two-step verification',connected:'Telegram account',config:'Server setup'}
const hints={
  login:'Sign in to access your private Telegram bot directory.',
  setup:'Use your Telegram API credentials and your own phone number.',
  code:'Check the Telegram app on your phone for a login code. Never share this code with anyone.',
  password:'Enter your Telegram two-step verification password. It will not be saved.',
  connected:'Sync reads your current and archived chats. Only bot details and chat dates are saved.',
}
export default function Panel({admin}) {
  const [state,set]=useState({step:'loading'})
  const [busy,waiting]=useState(false)
  const [error,fail]=useState('')
  const lock=useRef(false)
  async function request(action,fields={}) {
    if(lock.current) return
    lock.current=true
    waiting(true)
    fail('')
    try{
      for(let command=action;command;) {
        const response=await fetch('/api/panel',{method:'POST',
          headers:{'Content-Type':'application/json','X-Teledeck':'1'},
          body:JSON.stringify({action:command,...fields})})
        const data=await response.json()
        if(data.step) set(data)
        if(data.step==='setup' && ['code','password'].includes(command)) fail('The login attempt expired. Request another code.')
        if(data.error) {fail(data.error); break}
        if(!response.ok && !data.step) throw Error()
        command=['code','password'].includes(command) && data.step==='connected' ? 'sync' : ''
        if(!command) return data
        fields={}
      }
    }catch{fail('Unable to reach the server. Please retry.')}
    finally{waiting(false);lock.current=false}
  }
  useEffect(()=>{request('status')},[])
  const connected=state.step==='connected'
  const directory=connected && !admin
  const step=state.step
  return <>
    <Head><title>{admin?'Admin panel':'My bots'} · Teledeck</title>
      <meta name="robots" content="noindex,nofollow"/></Head>
    <header><div className="wrap top">
      <Link className="brand" href="/"><span><Bot size={25} strokeWidth={2.3}/></span>Teledeck</Link>
      <nav>
        <Link className={!admin?'active':''} href="/bots"><LayoutGrid/>My bots</Link>
        <Link className={admin?'active':''} href="/admin"><Settings2/>Admin panel</Link>
      </nav>
      <div className="status">{connected ? <><span className="pill"><i/>Connected</span>
        <Link href="/admin" className="initial" aria-label="Account settings">{state.account.slice(0,1).toUpperCase()}</Link></> :
        <span className="private"><LockKeyhole/>Private</span>}</div>
    </div></header>
    <main className="wrap">
      {directory ? <Directory {...{state,request,busy,error}}/> :
        <div className={connected?'settingsGrid':''}>
        <section className="admin">
          {step==='loading'?<>{!error && <LoaderCircle className="spin"/>}
            {error && <><p role="alert">{error}</p><button onClick={()=>request('status')}>Retry</button></>}</> :
            <>
              <div className="telegram"><Send size={27}/></div>
              <h1>{labels[step]}</h1>
              <p>{step==='code' && state.emailCode ? 'Enter the code Telegram sent to your login email.' : hints[step]}</p>
              {step==='connected' && <div className="account"><ShieldCheck/> {state.account}</div>}
              <form key={step} onSubmit={event=>{
                event.preventDefault()
                const data=Object.fromEntries(new FormData(event.currentTarget))
                if(step==='password'||step==='code'||step==='login') event.currentTarget.reset()
                request(step==='setup'?'send':step,data)
              }}>
                {step==='setup' && <>
                  <label>API ID<input required autoComplete="off" inputMode="numeric" placeholder="12345678" name="apiId"/></label>
                  <label>API hash<input required type="password" autoComplete="off" name="hash" placeholder="32-character API hash"/></label>
                  <a className="textlink" href="https://my.telegram.org/apps" target="_blank" rel="noreferrer">Get Telegram API credentials <ArrowUpRight/></a>
                  <label>Phone number<input name="phone" type="tel" placeholder="+880 1XXXXXXXXX" required/></label>
                </>}
                {step==='code' && <label>Login code<input required name="code" autoComplete="one-time-code" inputMode="numeric" maxLength={10}/></label>}
                {['password','login'].includes(step) && <label>{step==='login'?'Admin':'Telegram'} password<input type="password" required name="password" autoComplete={step==='login'?'current-password':'off'}/></label>}
                {error && !connected && <p role="alert">{error}</p>}
                {step==='connected' ? (busy ? <button type="button" disabled className="primary"><LoaderCircle className="spin"/>Syncing chats…</button> : <Link href="/bots" className="primary">View my bots <ArrowRight/></Link>) :
                 step!=='config' && <button className="primary" disabled={busy}>{busy?<LoaderCircle className="spin"/>:null}
                  {({login:'Sign in',setup:'Send login code',code:'Verify code',password:'Connect account'})[step]}</button>}
                {['code','password'].includes(step) && <button type="button" disabled={busy} onClick={()=>request('cancel')}>Start over</button>}
                {step==='connected' && <button type="button" disabled={busy} className="danger" onClick={()=>{
                  if(confirm('Log out of this Telegram session and erase its saved bot list?')) request('disconnect')
                }}>Disconnect Telegram</button>}
              </form>
              {!['login','config'].includes(step) && <button className="logout" disabled={busy} onClick={()=>request('logout')}><LogOut/>Sign out of admin</button>}
            </>}
        </section>
        {connected && <ChatSettings key={state.chat?.version || 'off'} {...{state,request,busy,error}}/>}
        </div>}
    </main>
  </>
}
function Directory({state,request,busy,error}) {
  const [query,search]=useState('')
  const [favOnly,filter]=useState(false)
  const [favorites,star]=useState([])
  const [sort,order]=useState('recent')
  const [list,toggle]=useState(false)
  const [copied,copy]=useState('')
  const key='teledeck-stars-'+state.profile
  useEffect(()=>{
    try{const saved=JSON.parse(localStorage.getItem(key))
      if(Array.isArray(saved)) star(saved)
    }catch{}
  },[key])
  const results=selectBots(state.bots,query,sort,favorites,favOnly)
  function favorite(username) {
    const next=favorites.includes(username)?favorites.filter(u=>u!==username):[...favorites,username]
    star(next)
    try{localStorage.setItem(key,JSON.stringify(next))}catch{}
  }
  async function clipboard(username) {
    try{
      await navigator.clipboard.writeText('@'+username)
      copy(username)
      setTimeout(()=>copy(''),1600)
    } catch { prompt('Copy username','@'+username) }
  }
  return <>
    <section className="banner">
      <div><h1>My bots</h1>
        <p>All your Telegram bot chats in one place.</p>
        <button className="primary" disabled={busy} onClick={()=>request('sync')}>
          <RefreshCw className={busy?'spin':''}/>{busy?'Syncing…':'Sync bots'}</button>
        {state.synced && <small>Synced {new Date(state.synced).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small>}
      </div><Illustration/>
    </section>
    <section className="customBar">
      <div><h2>Add by username</h2><p>Save a bot even if you haven’t chatted with it.</p></div>
      <AddBot bots={state.bots} {...{busy,request}} onAdded={()=>{search('');filter(false);order('recent')}}/>
    </section>
    {error && <p role="alert">{error}</p>}
    <section className="controls">
      <div className="tabs">
        <button aria-pressed={!favOnly} onClick={()=>filter(false)}>All bots <b>{state.bots.length}</b></button>
        <button aria-pressed={favOnly} onClick={()=>filter(true)}><Star/>Favorites <b>{state.bots.filter(b=>favorites.includes(favoriteKey(b))).length}</b></button>
      </div>
      <div className="tools">
        <div className="search"><Search/><input aria-label="Search bots" type="search" placeholder="Search bots..." value={query} onChange={e=>search(e.target.value)}/></div>
        <label className="sort"><select aria-label="Sort bots" value={sort} onChange={e=>order(e.target.value)}>
          <option value="recent">Recent</option><option value="name">A – Z</option><option value="reverse">Z – A</option>
        </select><ChevronDown/></label>
        <div className="views">{[LayoutGrid,List].map((Icon,i)=>
          <button key={i} aria-label={i?'List view':'Grid view'} aria-pressed={Number(list)===i} onClick={()=>toggle(!!i)}><Icon/></button>)}</div>
      </div>
    </section>
    <div className={list?'cards rows':'cards'}>
      {results.map(bot=>{
        const {username,name,verified}=bot
        const handle=favoriteKey(bot)
        const reason=unavailableReason(bot)
        const index=handle.split('').reduce((v,c)=>v+c.charCodeAt(0),0)%icons.length
        const Icon=icons[index] || Bot
        const starred=favorites.includes(handle)
        return <article key={bot.id || username}>
          <div className={'avatar c'+index}><Icon/></div>
          <div className="name"><h2 title={name}><span>{name}</span>{verified && <BadgeCheck aria-label="Verified"/>}</h2>
          <span title={username?'@'+username:'No public username'}>{username?'@'+username:'ID '+bot.id}</span>
          {reason && <small className="restriction">{reason}</small>}</div>
          <button className="star" aria-label={'Favorite '+name} aria-pressed={starred} onClick={()=>favorite(handle)}><Star/></button>
          <div className="actions">
            {username ? <a aria-label={'Open '+name+' in Telegram'} href={'https://t.me/'+username} target="_blank" rel="noreferrer"><Send/>Open in Telegram<ArrowUpRight/></a> : <span>Unavailable</span>}
            {bot.manual && <button className="manualTag" type="button" disabled={busy}
              aria-label={'Remove custom entry for '+name} title="Remove custom entry"
              onClick={()=>{
                if(confirm(bot.inDialogs===false?'Remove this custom bot from your list? This will not delete any Telegram chats.':'Remove the custom entry? The synced Telegram chat will stay in your list.'))
                  request('removeBot',{botId:bot.id})
              }}>Custom <X/></button>}
            {username && <button title="Copy username" aria-label={'Copy @'+username} onClick={()=>clipboard(username)}>{copied===username?<Check/>:<Copy/>}</button>}
          </div>
        </article>
      })}
    </div>
    {!results.length && <div className="empty"><CircleHelp/><h2>{query?'No matches':favOnly?'No favorites yet':state.synced?'No bot chats found':'Sync your Telegram chats'}</h2>
      <p>{query?'Try another name or username.':favOnly?'Use the star on a bot to save it here.':'Add a bot by username or select Sync bots to find existing chats.'}</p></div>}
  </>
}
