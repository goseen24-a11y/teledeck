import {useState} from 'react'
import {Check,Eye,EyeOff,Plus,RefreshCw,SlidersHorizontal,Trash2} from 'lucide-react'
import {cleanText,defaults,keyFor,notice,visible} from '../lib/display.mjs'

const parse=text=>text.split('\n').map(s=>s.trim()).filter(Boolean)
export default function DisplaySettings({bot,saved=defaults,request,busy,error}){
  const [draft,set]=useState(()=>fields(saved))
  const [samples,load]=useState(null)
  const [sample,choose]=useState(-1)
  const [example,type]=useState('')
  const [pending,pendingAction]=useState('')
  const [done,confirmSave]=useState(false)
  const settings={...draft,buttons:parse(draft.buttons),lines:parse(draft.lines)}
  const current=samples?.messages[sample]
  const result=cleanText(current?.text ?? example,settings)
  const labels=[...new Set(['/start',...(samples?.commands || []),
    ...(samples?.messages.flatMap(m=>m.rows.flat()) || []),...settings.buttons])]
  function fields(data){
    return {...data,buttons:data.buttons.join('\n'),lines:data.lines.join('\n')}
  }
  function change(values){
    confirmSave(false)
    set(old=>({...old,...values}))
  }
  function toggle(label){
    const next=settings.buttons.filter(b=>keyFor(b)!==keyFor(label))
    if(next.length===settings.buttons.length) next.push(label)
    change({buttons:next.join('\n')})
  }
  function edit(index,values){
    change({edits:draft.edits.map((entry,i)=>index===i?{...entry,...values}:entry)})
  }
  async function fetchSamples(){
    pendingAction('load')
    const data=await request('previewDisplay',{botId:bot.id})
    if(data?.samples){
      load(data.samples)
      choose(data.samples.messages.length ? 0 : -1)
    }
    pendingAction('')
  }
  async function save(e){
    e.preventDefault()
    pendingAction('save')
    confirmSave(false)
    const data=await request('saveDisplay',{botId:bot.id,settings})
    if(data?.step==='connected'){
      set(fields(data.displays?.[bot.id] || defaults))
      confirmSave(true)
    }
    pendingAction('')
  }
  return <section className="displayCard" id="customize">
    <div className="displayHead">
      <div><h2><SlidersHorizontal/>Customize chat</h2>
        <p>Website settings for <strong>@{bot.username}</strong>. Changes apply to new replies after saving.</p></div>
      <button type="button" disabled={busy} onClick={fetchSamples}>
        <RefreshCw className={pending==='load'?'spin':''}/>{samples?'Refresh replies':'Load recent replies'}
      </button>
    </div>
    <p className="sampleHint">Load up to 15 recent bot replies privately to pick buttons and preview changes. Samples stay out of the database. You can also enter labels and sample text yourself.</p>
    <form onSubmit={save}>
      <fieldset disabled={busy}>
        <div className="displayFields">
          <label>Welcome message
            <textarea rows={2} maxLength={500} value={draft.welcome} placeholder="Leave blank for the default greeting"
              onChange={e=>change({welcome:e.target.value})}/>
          </label>
          <label>Info banner
            <textarea rows={2} maxLength={300} value={draft.info} placeholder="Optional information above the privacy notice"
              onChange={e=>change({info:e.target.value})}/>
          </label>
          <label className="shortNotice"><input type="checkbox" checked={draft.compact} onChange={e=>change({compact:e.target.checked})}/>Use a shorter shared-chat notice</label>
          <h3>Buttons & commands</h3>
          <select aria-label="Button visibility" value={draft.onlyButtons?'only':'hide'} onChange={e=>change({onlyButtons:e.target.value==='only'})}>
            <option value="hide">Hide selected buttons</option>
            <option value="only">Show only selected buttons</option>
          </select>
          <p>Tap a label to hide or show it across all menus. Visitors can still type commands.</p>
          <div className="labelOptions">
            {labels.map(label=>{
              const show=visible(settings,label)
              return <button type="button" key={label} onClick={()=>toggle(label)} aria-pressed={show}
                aria-label={(show?'Hide ':'Show ')+label}>{show?<Eye/>:<EyeOff/>}<span>{label}</span></button>
            })}
          </div>
          <label>{draft.onlyButtons?'Labels to show':'Labels to hide'}
            <textarea value={draft.buttons} rows={3} placeholder={'One exact label per line, including emoji'} onChange={e=>change({buttons:e.target.value})}/>
          </label>
          {draft.onlyButtons && !settings.buttons.length && <p>All bot buttons, including /start, will be hidden.</p>}
          <h3>Reply text</h3>
          <select aria-label="Line filter" value={draft.onlyLines?'only':'hide'} onChange={e=>change({onlyLines:e.target.value==='only'})}>
            <option value="hide">Hide matching lines</option>
            <option value="only">Keep only matching lines</option>
          </select>
          <label>Words or phrases
            <textarea value={draft.lines} required={draft.onlyLines} rows={3} placeholder={draft.onlyLines?'Order ID\nStatus':'Join our channel\nSponsored'}
              onChange={e=>change({lines:e.target.value})}/>
          </label>
          <p>One phrase per line. Matches anywhere in a line, ignoring case. Text edits run next, in order, with exact capitalization.</p>
          {draft.edits.map((rule,i)=><div className="editRule" key={i}>
            <label>Find text<textarea required maxLength={4096} rows={2} value={rule.find} onChange={e=>edit(i,{find:e.target.value})}/></label>
            <label>Replace with<textarea maxLength={1000} rows={2} value={rule.replace} placeholder="Leave blank to remove" onChange={e=>edit(i,{replace:e.target.value})}/></label>
            <button type="button" onClick={()=>change({edits:draft.edits.filter((_,n)=>i!==n)})}><Trash2/>Remove edit</button>
          </div>)}
          {draft.edits.length<12 && <button type="button" className="addEdit" onClick={()=>change({edits:[...draft.edits,{find:'',replace:''}]})}><Plus/>Add text edit</button>}
        </div>
        <aside className="displayPreview">
          <h3><Eye/>Visitor preview</h3>
          <p className="previewNotice">{draft.info.trim() && <strong className="botInfo">{draft.info.trim()}</strong>}{notice(draft.compact)}</p>
          <p className="previewGreeting">{draft.welcome.trim() || (visible(settings,'/start')?'Type a message or send the start command.':'Type a message to begin.')}</p>
          {samples && !samples.messages.length && <p>No recent replies. Paste a sample below.</p>}
          {!!samples?.messages.length && <select value={sample} aria-label="Choose sample reply" onChange={e=>choose(Number(e.target.value))}>
            {samples.messages.map((m,i)=><option key={i} value={i}>{i+1}. {m.text.slice(0,50) || 'Button menu'}</option>)}
            <option value={-1}>Enter sample text</option>
          </select>}
          <label>{current?'Original reply':'Sample reply'}
            <textarea rows={5} maxLength={4096} readOnly={!!current} value={current?.text ?? example} placeholder="Paste a bot response to try your filters" onChange={e=>type(e.target.value)}/>
          </label>
          <strong>What visitors see</strong>
          <div className="previewChat" aria-live="polite">
            {result ? <div className="previewBubble">{result}</div> :
              <p>{current || example ? 'No reply text shown' : 'Your edited reply will appear here.'}</p>}
            {current?.rows.map((row,i)=><div key={i}>{row.filter(l=>visible(settings,l)).map((label,j)=><span key={j}>{label}</span>)}</div>)}
          </div>
          <p>Preview buttons are inactive. Only your saved rules and greeting are stored.</p>
        </aside>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="displayActions">
        <button type="button" disabled={busy} onClick={()=>change(fields(defaults))}>Reset to defaults</button>
        <button className="primary" disabled={busy} type="submit">{pending==='save'?'Saving…':'Save customization'}</button>
      </div>
      {done && <p className="savedRules" role="status"><Check/>Saved for @{bot.username}. Reload the public chat to see changes.</p>}
    </form>
  </section>
}
