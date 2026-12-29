import DisplaySettings from './DisplaySettings'
import AddBot from './AddBot'
import {useState} from 'react'
import {Globe,RefreshCw,ArrowUpRight} from 'lucide-react'
import {selectable,unavailableReason} from '../lib/core.mjs'

export default function ChatSettings({state,request,busy,error}){
  const active=state.bots.find(b=>state.chat && b.id===state.chat.botId)
  const bots=[...state.bots].sort((a,b)=>a.name.localeCompare(b.name))
  const [botId,select]=useState(active?.id || '')
  const [standalone,allow]=useState(!!state.chat?.standalone)
  const [accept,check]=useState(false)
  const chosen=bots.find(b=>b.id===botId && selectable(b))
  return <><section className="admin sharing">
    <div className="sharingHead"><Globe/><h2>Public bot chat</h2>
      <span className={active?'pill':'private'}>{active?'Live':'Off'}</span>
    </div>
    <p>{active?'Anyone visiting the chat page can message @'+active.username+' through your Telegram account.':'Choose one bot for everyone visiting your chat page.'}</p>
    <button className="syncLink" type="button" disabled={busy} onClick={()=>request('sync')}><RefreshCw className={busy?'spin':''}/>Sync bots</button>
    <AddBot {...{request,busy}} onAdded={bot=>{select(selectable(bot)?bot.id:'');check(false)}}/>
    {chosen && <a href="#customize" className="customizeLink">Customize buttons & text ↓</a>}
    {error && <p role="alert">{error}</p>}
    {!bots.length ? <p>Add a bot by username or sync your Telegram chats.</p> :
      <form onSubmit={e=>{e.preventDefault();request('enableChat',{botId,standalone,accept}).then(data=>{if(data?.chat) check(false)})}}>
        <label>Bot on the chat page
          <select value={chosen?.id || ''} disabled={busy} required onChange={e=>{select(e.target.value);check(false)}}>
            <option value="">Select a bot ({bots.length})</option>
            {bots.map(b=>{
              const reason=unavailableReason(b)
              return <option key={b.id || b.username} value={b.id || b.username} disabled={!!reason}>
                {b.name}{b.username?' (@'+b.username+')':''}{reason?' — '+reason:''}
              </option>
            })}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={standalone} onChange={e=>{allow(e.target.checked);check(false)}}/>
          <span>Include replies without a reply reference
            <em>{standalone?'Delayed or unrelated messages from this bot may appear for another visitor.':'By default, only direct replies to the visitor’s message are shown.'}</em>
          </span></label>
        <div className="risk">All visitors use the same Telegram conversation and your permissions with the bot. Use a dedicated bot without private data, payments or account controls.</div>
        <label className="check"><input type="checkbox" checked={accept} required onChange={e=>check(e.target.checked)}/><span>I trust this bot for public use through my account.</span></label>
        <button type="submit" className="primary" disabled={busy || !accept || !chosen}>{active?'Save chat settings':'Enable public chat'}</button>
      </form>}
    {active && <div className="liveActions">
      <a href="/chat" target="_blank" rel="noreferrer">Open chat <ArrowUpRight/></a>
      <button className="danger" disabled={busy} onClick={()=>request('disableChat')}>Turn off chat</button>
    </div>}
  </section>
  {chosen && <DisplaySettings key={chosen.id} bot={chosen} saved={state.displays?.[chosen.id]} {...{request,busy,error}}/>}
  </>
}
