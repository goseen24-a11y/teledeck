import Head from 'next/head'
import Link from 'next/link'
import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,ArrowUpRight,ChevronDown,Globe2,House,Info,Maximize,MessageSquare,Minimize,Plus,RotateCw,Settings2,X} from 'lucide-react'
import {address,home,navigate,newTab} from '../lib/browser.mjs'

const label=url=>url===home ? 'Gmail Farmer' : url ? new URL(url).hostname : 'New tab'
const locationOf=tab=>tab.entries[tab.index]

function Tool({title,children,...props}){
  return <button type="button" aria-label={title} title={title} {...props}>{children}</button>
}

export default function Browser(){
  const [tabs,setTabs]=useState([newTab(1,home)])
  const [active,select]=useState(1)
  const [draft,edit]=useState(home)
  const [invalid,warn]=useState(false)
  const [help,explain]=useState(false)
  const [issue,status]=useState(null)
  const [dismissed,dismiss]=useState(false)
  const [full,expand]=useState(false)
  const nextId=useRef(2)
  const bar=useRef(null)
  const strip=useRef(null)
  const tab=tabs.find(t=>t.id===active)
  const url=locationOf(tab)
  useEffect(()=>{
    const controller=new AbortController()
    fetch('/api/home-status',{signal:controller.signal,credentials:'omit'})
      .then(r=>r.json()).then(data=>status(data.issue)).catch(()=>{})
    return ()=>controller.abort()
  },[])
  useEffect(()=>{
    strip.current?.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})
    if(!url) bar.current?.focus()
  },[active,url])
  useEffect(()=>{
    const close=e=>{if(e.key==='Escape'){expand(false);explain(false);warn(false)}}
    window.addEventListener('keydown',close)
    return ()=>window.removeEventListener('keydown',close)
  },[])
  function activate(t){
    select(t.id)
    edit(locationOf(t))
    warn(false)
    explain(false)
    dismiss(false)
  }
  function add(){
    const t=newTab(nextId.current++)
    setTabs([...tabs,t])
    activate(t)
  }
  function close(t){
    const remaining=tabs.filter(other=>other.id!==t.id)
    if(!remaining.length) remaining.push(newTab(nextId.current++))
    if(active===t.id) activate(remaining[Math.min(tabs.indexOf(t),remaining.length-1)])
    setTabs(remaining)
  }
  function go(destination){
    const updated=navigate(tab,destination)
    setTabs(tabs.map(t=>t===tab?updated:t))
    activate(updated)
    bar.current?.blur()
  }
  function submit(event){
    event.preventDefault()
    const value=address(draft,window.location.origin)
    if(!value) return warn(true)
    go(value)
  }
  return <>
    <Head><title>{label(url)} · Browser</title></Head>
    <main className={'webBrowser'+(full?' expanded':'')}>
      <div className="tabline">
        <div className="openTabs" ref={strip}>
          {tabs.map(t=><div key={t.id} className="webTab" aria-current={t===tab}>
            <button onClick={()=>activate(t)} title={locationOf(t)}><Globe2/><span>{label(locationOf(t))}</span></button>
            <Tool title={'Close '+label(locationOf(t))} onClick={()=>close(t)}><X/></Tool>
          </div>)}
        </div>
        <Tool title="New tab" disabled={tabs.length>=10} onClick={add}><Plus/></Tool>
        <div className="browserLinks">
          <Link href="/chat" title="Open chat" aria-label="Open chat"><MessageSquare/><span>Chat</span></Link>
          <Link href="/admin" aria-label="Admin panel" title="Admin panel"><Settings2/></Link>
        </div>
      </div>
      <form className="browserBar" onSubmit={submit}>
        <Tool title="Back" disabled={tab.index===0} onClick={()=>go(-1)}><ArrowLeft/></Tool>
        <Tool title="Forward" disabled={tab.index===tab.entries.length-1} onClick={()=>go(1)}><ArrowRight/></Tool>
        <Tool title="Reload" disabled={!url} onClick={()=>go(0)}><RotateCw/></Tool>
        <Tool title="Home" onClick={()=>go(home)}><House/></Tool>
        <div className="webAddress">
          <Tool title="Page information" aria-expanded={help} onClick={()=>{explain(!help);warn(false)}}><Info/></Tool>
          <input type="text" inputMode="url" aria-label="Web address" ref={bar} value={draft}
            autoCapitalize="none" autoComplete="off" spellCheck="false" enterKeyHint="go"
            placeholder="Enter an HTTPS address" onFocus={e=>e.target.select()}
            onChange={e=>{edit(e.target.value);warn(false)}} onKeyDown={e=>{
              if(e.key==='Escape'){edit(url);bar.current?.blur()}
            }}/>
          {draft!==url && <button type="submit" aria-label="Go"><ArrowRight/></button>}
        </div>
        <Tool title={full?'Exit focus mode':'Focus mode'} onClick={()=>expand(!full)}>{full?<Minimize/>:<Maximize/>}</Tool>
      </form>
      {invalid && <div className="browserProblem" role="alert">Enter an external HTTPS web address.</div>}
      {url===home && issue && !dismissed && <div className="browserProblem" role="status">
        <span>Homepage check · {issue}. The site may not display here.</span>
        <button onClick={()=>go(0)}>Retry</button>
        <Tool title="Dismiss" onClick={()=>dismiss(true)}><X/></Tool>
      </div>}
      {help && <div className="pageDetails">
        <div><strong>{label(url)}</strong><Tool title="Close information" onClick={()=>explain(false)}><ChevronDown/></Tool></div>
        <p>The bar and arrows track addresses entered here. Links inside a site may change its page without updating the bar. Some sites block embedding or require their own app. Pop-ups and redirects out of this browser are disabled.</p>
        {url && <button onClick={()=>go(0)}><RotateCw/>Reload page</button>}
      </div>}
      <div className="webContent">
        {tabs.map(t=>{
          const src=locationOf(t)
          return src ? <iframe key={t.id+'-'+t.revision} title={label(src)} hidden={t!==tab}
            src={src} referrerPolicy="no-referrer" sandbox="allow-scripts allow-forms allow-same-origin"/> :
            <div key={t.id} className="blankTab" hidden={t!==tab}>
              <Globe2/><h1>New tab</h1><button onClick={()=>go(home)}>Gmail Farmer <ArrowUpRight/></button>
            </div>
        })}
      </div>
    </main>
  </>
}
