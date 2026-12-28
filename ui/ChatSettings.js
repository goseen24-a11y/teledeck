import {useState} from 'react'
import {Globe,RefreshCw,ArrowUpRight} from 'lucide-react'
import {selectable} from '../lib/core.mjs'

export default function ChatSettings({state,request,busy}){
  const active=state.bots.find(b=>state.chat && b.id===state.chat.botId)
  const bots=state.bots.filter(selectable).sort((a,b)=>a.name.localeCompare(b.name))
  const [botId,select]=useState(active?.id || '')
  const [standalone,allow]=useState(!!state.chat?.standalone)
  const [accept,check]=useState(false)
  return <section className="admin sharing">
    <div className="sharingHead"><Globe/><h2>Public bot chat</h2>
      <span className={active?'pill':'private'}>{active?'Live':'Off'}</span>
    </div>
    <p>{active?'Anyone visiting the homepage can message @'+active.username+' through your Telegram account.':'Choose one bot for everyone visiting your homepage.'}</p>
    <button className="syncLink" type="button" disabled={busy} onClick={()=>request('sync')}><RefreshCw className={busy?'spin':''}/>Sync bots</button>
    {!bots.length ? <p>Click Sync bots to refresh the list. If it stays empty, start a chat with a bot in Telegram and sync again. Some sensitive bots are excluded.</p> :
      <form onSubmit={e=>{e.preventDefault();request('enableChat',{botId,standalone,accept})}}>
        <label>Bot on the homepage
          <select value={botId} disabled={busy} required onChange={e=>{select(e.target.value);check(false)}}>
            <option value="">Select a bot</option>
            {bots.map(b=><option key={b.id} value={b.id}>{b.name} (@{b.username})</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={standalone} onChange={e=>{allow(e.target.checked);check(false)}}/>
          <span>Include replies without a reply reference
            <em>{standalone?'Delayed or unrelated messages from this bot may appear for another visitor.':'By default, only direct replies to the visitor’s message are shown.'}</em>
          </span></label>
        <div className="risk">All visitors use the same Telegram conversation and your permissions with the bot. Use a dedicated bot without private data, payments or account controls.</div>
        <label className="check"><input type="checkbox" checked={accept} required onChange={e=>check(e.target.checked)}/><span>I trust this bot for public use through my account.</span></label>
        <button type="submit" className="primary" disabled={busy || !accept || !botId}>{active?'Save chat settings':'Enable public chat'}</button>
      </form>}
    {active && <div className="liveActions">
      <a href="/" target="_blank" rel="noreferrer">Open chat <ArrowUpRight/></a>
      <button className="danger" disabled={busy} onClick={()=>request('disableChat')}>Turn off chat</button>
    </div>}
  </section>
}
