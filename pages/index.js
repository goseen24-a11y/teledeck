import Head from 'next/head'
import Link from 'next/link'
import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,ArrowUpRight,ChevronDown,Globe2,House,Info,Maximize,MessageSquare,Minimize,Plus,RotateCw,Search,Settings2,X} from 'lucide-react'
import {destination,engines,frameUrl,googleHome,home,navigate,newTab,searchInfo,searchUrl} from '../lib/browser.mjs'

function label(url){
  if(!url) return 'New tab'
  if(url===home) return 'Gmail Farmer'
  if(url===googleHome) return 'Google'
  const search=searchInfo(url)
  return search ? search.query+' · '+search.engine : new URL(url).hostname
}
const locationOf=tab=>tab.entries[tab.index]

function Tool({title,children,...props}){
  return <button type="button" aria-label={title} title={title} {...props}>{children}</button>
}

function PageFrame({src,hidden,onRetry}){
  const [waiting,setWaiting]=useState(true)
  const [slow,showSlow]=useState(false)
  useEffect(()=>{
    if(!waiting) return
    const timer=setTimeout(()=>showSlow(true),12000)
    return ()=>clearTimeout(timer)
  },[waiting])
  return <div className="frameHost" hidden={hidden}>
    {waiting && <div className="frameProgress" role="progressbar" aria-label="Loading page"/>}
    {waiting && slow && <div className="slowPage">Still loading… <button onClick={onRetry}>Retry</button></div>}
    <iframe title={label(src)} src={frameUrl(src)} onLoad={()=>setWaiting(false)}
      referrerPolicy="no-referrer" sandbox="allow-scripts allow-forms allow-same-origin"/>
  </div>
}

function StartPage({onGo}){
  const [query,type]=useState('')
  return <div className="blankTab">
    <div className="startIcon"><Globe2/></div>
    <h1>New tab</h1>
    <form onSubmit={e=>{e.preventDefault();onGo(query)}} className="startSearch">
      <Search/>
      <input aria-label="New tab search" value={query} placeholder="Search Google or enter a website"
        maxLength={4096} onChange={e=>type(e.target.value)} autoComplete="off"/>
      <button aria-label="Submit search" disabled={!query.trim()}><ArrowRight/></button>
    </form>
    <div className="quickSites">
      <button onClick={()=>onGo(googleHome)}><Search/>Google</button>
      <button onClick={()=>onGo(home)}>Gmail Farmer <ArrowUpRight/></button>
    </div>
  </div>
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
  const search=searchInfo(url)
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
  function open(valueEntered){
    const value=destination(valueEntered,window.location.origin)
    if(!value){explain(false);warn(true);return}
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
          {url===home && <button type="button" className="quickGoogle" onClick={()=>go(googleHome)}
            title="Open Google" aria-label="Open Google"><Search/><span>Google</span></button>}
          <Link href="/chat" title="Open chat" aria-label="Open chat"><MessageSquare/><span>Chat</span></Link>
          <Link href="/admin" aria-label="Admin panel" title="Admin panel"><Settings2/></Link>
        </div>
      </div>
      <form className="browserBar" onSubmit={event=>{event.preventDefault();open(draft)}}>
        <Tool title="Back" disabled={tab.index===0} onClick={()=>go(-1)}><ArrowLeft/></Tool>
        <Tool title="Forward" disabled={tab.index===tab.entries.length-1} onClick={()=>go(1)}><ArrowRight/></Tool>
        <Tool title="Reload" disabled={!url} onClick={()=>go(0)}><RotateCw/></Tool>
        <Tool title="Home" onClick={()=>go(home)}><House/></Tool>
        <div className="webAddress">
          <Tool title="Page information" aria-expanded={help} onClick={()=>{explain(!help);warn(false)}}><Info/></Tool>
          <input type="text" inputMode="search" aria-label="Web address" ref={bar} value={draft}
            autoCapitalize="none" autoComplete="off" spellCheck="false" enterKeyHint="search" maxLength={4096}
            placeholder="Search Google or enter a website" onFocus={e=>e.target.select()}
            onChange={e=>{edit(e.target.value);warn(false)}} onKeyDown={e=>{
              if(e.key==='Escape'){edit(url);bar.current?.blur()}
            }}/>
          {draft!==url && <button type="submit" aria-label="Go"><ArrowRight/></button>}
        </div>
        <Tool title={full?'Exit focus mode':'Focus mode'} onClick={()=>expand(!full)}>{full?<Minimize/>:<Maximize/>}</Tool>
      </form>
      {invalid && <div className="browserProblem" role="alert">Enter a search term or a valid external web address.</div>}
      {search && <div className="engineRow" aria-label="Search providers">
        <span>Search with</span>
        {engines.map(engine=><button key={engine} aria-pressed={search.engine===engine}
          onClick={()=>go(searchUrl(search.query,engine))}>{engine}</button>)}
        <button className="editQuery" title="Edit search" aria-label="Edit search" onClick={()=>{
          edit(search.query)
          requestAnimationFrame(()=>{bar.current?.focus();bar.current?.select()})
        }}><Search/><span>{search.query}</span></button>
      </div>}
      {url===home && issue && !dismissed && <div className="browserProblem" role="status">
        <span>Homepage check · {issue}. The site may not display here.</span>
        <button onClick={()=>go(0)}>Retry</button>
        <Tool title="Dismiss" onClick={()=>dismiss(true)}><X/></Tool>
      </div>}
      {help && <div className="pageDetails">
        <div><strong>{label(url)}</strong><Tool title="Close information" onClick={()=>explain(false)}><ChevronDown/></Tool></div>
        <p>Type a site or search Google in the address bar. Choose Bing or Wikipedia to repeat a search. The arrows track addresses entered here. Links inside a site may change its page without updating the bar. Some sites block embedding or require their own app. Pop-ups and redirects out of this browser are disabled.</p>
        {url && <button onClick={()=>go(0)}><RotateCw/>Reload page</button>}
      </div>}
      <div className="webContent">
        {tabs.map(t=>{
          const src=locationOf(t)
          return src ? <PageFrame key={t.id+'-'+t.revision} src={src} hidden={t!==tab} onRetry={()=>go(0)}/> :
            <div key={t.id} hidden={t!==tab} className="startHost"><StartPage onGo={open}/></div>
        })}
      </div>
    </main>
  </>
}
