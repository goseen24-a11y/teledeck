import {useEffect,useRef,useState} from 'react'
import {RotateCw,LoaderCircle,PanelTop,MessageSquare} from 'lucide-react'
import Link from 'next/link'
import {isAppReady} from '../lib/browser.mjs'

export default function MiniAppFrame({src,hidden,onRetry}){
  const frame=useRef(null)
  const [phase,setPhase]=useState('loading')
  const [issue,setIssue]=useState(null)
  const covered=phase==='loading' || phase==='unconfirmed'
  useEffect(()=>{
    const controller=new AbortController()
    const ready=event=>{
      if(isAppReady(event,frame.current?.contentWindow)) setPhase('ready')
    }
    window.addEventListener('message',ready)
    // A frame load event can also mean the browser displayed a refusal page.
    const timer=setTimeout(()=>setPhase(old=>old==='loading'?'unconfirmed':old),3500)
    fetch('/api/home-status',{credentials:'omit',cache:'no-store',signal:controller.signal})
      .then(r=>r.json()).then(data=>setIssue(data.issue)).catch(()=>{})
    return ()=>{
      clearTimeout(timer)
      controller.abort()
      window.removeEventListener('message',ready)
    }
  },[])
  return <div className="frameHost" hidden={hidden}>
    <iframe ref={frame} title="Gmail Farmer" src={src}
      tabIndex={covered?-1:undefined} aria-hidden={covered}
      className={covered?'pendingApp':undefined}
      referrerPolicy="no-referrer" sandbox="allow-forms allow-scripts allow-same-origin"/>
    {covered && <section className="appLaunch">
      <div className="launchPanel" role="status">
        {phase==='loading' ? <>
          <LoaderCircle className="spin"/>
          <h1>Opening Gmail Farmer…</h1>
        </> : <>
          <div className="launchIcon"><PanelTop/></div>
          <h1>Gmail Farmer needs Telegram</h1>
          <p>The mini app hasn’t confirmed startup. It normally starts from its Telegram bot and may refuse to load inside another site.</p>
          {issue && <p className="launchIssue">Server check · {issue}</p>}
          <div className="launchActions">
            <button className="primary" type="button" onClick={onRetry}><RotateCw/>Retry here</button>
            <button className="showFrame" type="button" onClick={()=>setPhase('manual')}>View original page</button>
          </div>
          <Link href="/chat"><MessageSquare/>Go to site chat</Link>
        </>}
      </div>
    </section>}
  </div>
}
