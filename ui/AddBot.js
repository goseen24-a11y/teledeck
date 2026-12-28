import {useState} from 'react'
import {AtSign,LoaderCircle,Plus} from 'lucide-react'
import {unavailableReason} from '../lib/core.mjs'

export default function AddBot({request,busy,onAdded,bots}){
  const [username,setName]=useState('')
  const [adding,setAdding]=useState(false)
  const [notice,setNotice]=useState('')
  async function add(event) {
    event.preventDefault()
    if(busy || !username.trim()) return
    setNotice('')
    setAdding(true)
    try{
      const data=await request('addBot',{username:username.trim()})
      if(data?.step!=='connected') return
      const bot=data.bots[0]
      setName('')
      const reason=unavailableReason(bot)
      setNotice({id:bot.id,text:'@'+bot.username+' saved to My bots.'+(reason?' '+reason+'.':'')})
      onAdded(bot)
    }finally{setAdding(false)}
  }
  return <div className="addBot">
    <form onSubmit={add}>
      <label><AtSign aria-hidden="true"/><input aria-label="Bot username" value={username}
        autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={100}
        disabled={busy} placeholder="Username or t.me link" onChange={e=>{setName(e.target.value);setNotice('')}}/></label>
      <button type="submit" className="primary" disabled={busy || !username.trim()}>
        {adding?<LoaderCircle className="spin"/>:<Plus/>}Add bot
      </button>
    </form>
    {notice && (!bots || bots.some(b=>b.id===notice.id && b.manual)) && <p role="status">{notice.text}</p>}
  </div>
}
