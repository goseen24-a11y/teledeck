import {Api,utils} from 'teleproto'
import {Problem,fromUser,selectable} from './core.mjs'

export function parseUsername(value) {
  const name=typeof value==='string' ? value.trim() : ''
  const match=name.match(/^(?:@|(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/)?([A-Za-z0-9_]{1,32})\/?$/i)
  if(!match) throw new Problem('Enter a Telegram bot username like @example_bot or a t.me profile link.')
  return match[1]
}

export async function resolveBot(client,username) {
  const resolved=await client.invoke(new Api.contacts.ResolveUsername({username}))
  const id=resolved.peer?.userId?.toString()
  const user=id && resolved.users?.find(u=>String(u.id)===id)
  if(!user?.bot || user.deleted) throw new Problem('That username does not belong to an active Telegram bot.')
  const bot=fromUser(user)
  if(!bot?.username) throw new Problem('This bot has no active public username.')
  return {...bot,id}
}

// Only collect direct dialogs. A response can also contain unrelated users
// mentioned by the most recent messages in groups and channels.
export async function readFolder(client,folderId,found) {
  const seen=new Set()
  const cursors=new Set()
  let cursor={offsetId:0,offsetDate:0,offsetPeer:new Api.InputPeerEmpty()}
  let excludePinned=false
  for(;;){
    const page=await client.invoke(new Api.messages.GetDialogs({
      folderId,excludePinned,limit:100,hash:0,...cursor
    }))
    if(!page.dialogs) throw new Problem('Telegram returned an incomplete folder. Please sync again.',502)
    const users=new Map(page.users.map(u=>[String(u.id),u]))
    const dates=new Map()
    for(const m of page.messages){
      if(m.peerId && m.date) dates.set(utils.getPeerId(m.peerId)+'/'+m.id,m.date)
    }
    const dialogs=page.dialogs.filter(d=>d.className==='Dialog' && d.peer)
    for(const d of dialogs){
      const key=utils.getPeerId(d.peer)
      // Later pages may report a total that excludes pinned dialogs.
      if(!d.pinned) seen.add(key)
      const user=users.get(d.peer.userId?.toString())
      const bot=fromUser(user)
      if(!bot) continue
      const id=String(user.id)
      const date=dates.get(key+'/'+d.topMessage) || 0
      const old=found.get(id)
      if(!old || date>old.date || (!old.username && bot.username)) found.set(id,{...bot,id,date})
    }
    // A short slice is not necessarily the last page. Only the final
    // Dialogs constructor, exhaustion or the reported total ends the scan.
    if(page.className==='messages.Dialogs' || !page.dialogs.length || seen.size>=page.count) break
    const last=dialogs.findLast(d=>!d.pinned && d.topMessage)
    if(!last && !excludePinned){excludePinned=true; continue}
    if(!last) throw new Problem('Telegram did not return a page cursor. Your previous list was kept.',502)
    const key=utils.getPeerId(last.peer)
    const marker=key+'/'+last.topMessage
    if(cursors.has(marker)) throw new Problem('Telegram repeated a page. Your previous list was kept. Please retry.',502)
    cursors.add(marker)
    const entity=last.peer.userId ? users.get(String(last.peer.userId)) :
      page.chats.find(c=>utils.getPeerId(c)===key)
    let offsetPeer
    try {offsetPeer=utils.getInputPeer(entity)}
    catch {offsetPeer=await client.getInputEntity(last.peer)}
    cursor={offsetId:last.topMessage,offsetDate:dates.get(marker)||0,offsetPeer}
    excludePinned=true
  }
}

export function mergeDirectory(state,found) {
  for(const saved of state.bots || []){
    if(!saved.manual) continue
    const current=found.get(saved.id)
    found.set(saved.id,current ? {...current,manual:true} : {...saved,inDialogs:false})
  }
  const bots=[...found.values()].sort((a,b)=>(b.date||0)-(a.date||0))
  const chat=selectable(found.get(state.chat?.botId)) ? state.chat : null
  return {bots,chat,synced:Date.now()}
}

export function addToDirectory(bots,bot) {
  const existing=bots.find(b=>b.id===bot.id)
  const item={...bot,manual:true,date:existing?.date||0,inDialogs:existing ? existing.inDialogs!==false : false}
  return [item,...bots.filter(b=>b.id!==item.id)]
}

export function removeCustom(state,id) {
  const item=state.bots?.find(b=>b.id===id && b.manual)
  if(state.step!=='connected' || !item) throw new Problem('Custom bot not found.',404)
  if(state.chat?.botId===id && item.inDialogs===false)
    throw new Problem('Turn off public chat or select a different bot before removing this one.')
  const bots=state.bots.filter(b=>b!==item || item.inDialogs!==false)
    .map(b=>b===item ? {...b,manual:false} : b)
  return {...state,bots}
}
