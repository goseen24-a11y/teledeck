import {randomUUID} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import {Problem,selectable} from './core.mjs'

export function configureChat(state, body) {
  if (state.step!=='connected') throw new Problem('Connect Telegram first.',409)
  if (body.action==='disableChat') return {...state,chat:null}
  const bot=state.bots.find(b=>b.id===body.botId)
  if (!selectable(bot)) throw new Problem('Sync your bots and select an eligible bot.')
  if (body.accept!==true) throw new Problem('Confirm that this bot is safe for public use.')
  return {...state,chat:{botId:bot.id,version:randomUUID(),standalone:body.standalone===true}}
}

export function publicBot(state) {
  if (state.step!=='connected' || !state.chat) return null
  const bot=state.bots.find(b=>b.id===state.chat.botId)
  if (!selectable(bot)) return null
  return {name:bot.name,username:bot.username,verified:!!bot.verified,version:state.chat.version}
}

export function validateMessage(body) {
  if (typeof body?.text!=='string' || !body.text.trim() || body.text.length>1000)
    throw new Problem('Write a message of up to 1,000 characters.')
  if (typeof body.version!=='string' || body.version.length!==36)
    throw new Problem('Reload the page to check the current bot.',409)
  return body.text.trim()
}

export function selectReplies(messages, sentId, botId, standalone) {
  const incoming=messages.filter(m=>m.id>sentId && !m.out && String(m.senderId)===botId &&
    String(m.peerId?.userId)===botId && !m.replyTo?.replyToPeerId)
  // Another outgoing message makes an unthreaded answer ambiguous.
  const allow=standalone && !messages.some(m=>m.out && m.id>sentId)
  return incoming.filter(m=>m.replyToMsgId===sentId || (allow && !m.replyTo && !m.replyToMsgId))
    .sort((a,b)=>a.id-b.id).slice(0,5).map(m=>m.message?.trim() || 'The bot sent non-text content.')
}

export async function exchange(client,state,body,pause=sleep) {
  const bot=publicBot(state)
  if(!bot || bot.version!==body.version) throw new Problem('This chat has changed. Reload to continue.',409)
  const text=validateMessage(body)
  // Resolve on every exchange. A username reassigned to another user must never receive a message.
  const peer=await client.getEntity('@'+bot.username)
  if(!peer?.bot || String(peer.id)!==state.chat.botId) throw new Problem('This bot is unavailable. The owner needs to sync again.',409)
  const sent=await client.sendMessage(peer,{message:text,formattingEntities:[],linkPreview:false,clearDraft:false})
  if(!Number.isSafeInteger(sent?.id) || sent.id<=0) throw new Problem('Delivery could not be confirmed. Avoid resending immediately.',502)
  let replies=[]
  for(const delay of [750,1000,1500,2000,2500,3000,4000,5000]){
    await pause(delay)
    const recent=await client.getMessages(peer,{limit:15,minId:sent.id})
    const next=selectReplies(recent,sent.id,state.chat.botId,state.chat.standalone)
    if(replies.length) return next.length ? next : replies
    replies=next
  }
  return replies
}
