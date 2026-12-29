import {customize} from './customize.mjs'
import {identityFilter,selectedBot,visible} from './display.mjs'
import {Api,utils} from 'teleproto'
import {checkedCallback,isBotMessage,present,readButton,revision,webLink} from './buttons.mjs'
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

function activeBot(state) {
  if (state.step!=='connected' || !state.chat) return null
  const bot=state.bots.find(b=>b.id===state.chat.botId)
  return selectable(bot) ? bot : null
}

// Only send the chat version and enabled UI controls to unauthenticated clients.
export function publicBot(state) {
  const bot=activeBot(state)
  if(!bot) return null
  const display=state.displays?.[bot.id]
  const welcome=display?.showWelcome && identityFilter(bot).clean(display.welcome)
  return {version:state.chat.version,
    ...(welcome ? {welcome} : {}),
    ...(!visible(display,'/start') ? {hideStart:true} : {})}
}

export function validateMessage(body) {
  if (typeof body?.text!=='string' || !body.text.trim() || body.text.length>1000)
    throw new Problem('Write a message of up to 1,000 characters.')
  if (typeof body.version!=='string' || body.version.length!==36)
    throw new Problem('Reload the page to check the current bot.',409)
  return body.text.trim()
}

export function prepareAction(body,visitor){
  if(body?.photo!==undefined) throw new Problem('Use the photo upload button.')
  if(body?.button!==undefined){
    if(body.text!==undefined) throw new Problem('Send one action at a time.')
    return {version:body.version,press:readButton(body.button,visitor,body.version),visitor}
  }
  return {version:body?.version,text:validateMessage(body),visitor,menu:body.menu===true}
}

export function selectReplies(messages,after,botId,standalone,parents=[after]){
  const allow=standalone && !messages.some(m=>m?.out && m.id>after)
  return messages.filter(m=>isBotMessage(m,botId) && m.id>after &&
    (parents.includes(m.replyToMsgId) || (allow && !m.replyTo && !m.replyToMsgId)))
    .sort((a,b)=>a.id-b.id).slice(0,5)
}

async function callback(client,peer,chat,ref,visitor,pause){
  if(ref.botId!==chat.botId || ref.version!==chat.version || ref.visitor!==visitor ||
     ref.expires<=Date.now()) throw new Problem('Chat changed. Request a new menu.',409)
  const [source]=await client.getMessages(peer,{ids:[ref.mid]})
  const data=checkedCallback(source,ref)
  const [last]=await client.getMessages(peer,{limit:1})
  if(!last?.id) throw new Problem('The bot menu is no longer available.',409)
  const after=Math.max(ref.mid,last.id)
  let answer,timeout=false
  try{
    const request=new Api.messages.GetBotCallbackAnswer({
      peer:await client.getInputEntity(peer),msgId:ref.mid,data
    })
    answer=await client.invoke(request,undefined,{maxRetryCount:0})
  }catch(error){
    // Some bots edit the source message but never acknowledge their callback.
    if(error.errorMessage==='BOT_RESPONSE_TIMEOUT') timeout=true
    else if(['MESSAGE_ID_INVALID','DATA_INVALID','BUTTON_DATA_INVALID'].includes(error.errorMessage))
      throw new Problem('The button is no longer available. Ask for a new menu.',409)
    else throw error
  }
  const result={replies:[]}
  const href=webLink(answer?.url)
  if(answer?.message || href) result.answer={text:answer.message||'',alert:!!answer.alert,href}
  // A callback can edit a menu in place, send another reply, or do both.
  const parents=[ref.mid,ref.rootId]
  for(const delay of [350,850,1300,2000,3000,4000]){
    await pause(delay)
    const recent=await client.getMessages(peer,{limit:20})
    const hadUpdate=!!result.edit || result.replies.length>0
    let current=recent.find(m=>m?.id===ref.mid)
    if(!current) [current]=await client.getMessages(peer,{ids:[ref.mid]})
    if(isBotMessage(current,chat.botId) && current.id===ref.mid && revision(current)!==ref.rev)
      result.edit=present(current,chat,visitor,ref.rootId)
    if(!current) result.deleted=true
    else delete result.deleted
    const matched=selectReplies(recent,after,chat.botId,chat.standalone,parents)
    if(matched.length) result.replies=matched.map(m=>present(m,chat,visitor,ref.rootId))
    if(hadUpdate || (result.answer && delay>=1300)) break
  }
  if(!result.answer && !result.edit && !result.replies.length)
    result.note=timeout?'The bot did not confirm the action.':'Button pressed. No new reply was received.'
  return result
}

async function botCommands(client,peer){
  try{
    const result=await client.invoke(new Api.users.GetFullUser({id:utils.getInputUser(peer)}),
      undefined,{timeout:3500,maxRetryCount:0})
    const info=result.fullUser?.botInfo
    if(!info || String(result.fullUser.id)!==String(peer.id)) return []
    return (info.commands||[]).filter(c=>!c.ephemeral && /^[a-z0-9_]{1,32}$/i.test(c.command))
      .slice(0,100).map(c=>({label:'/'+c.command,description:c.description||''}))
  }catch{
    // An optional menu lookup must not lose the bot's response.
    return []
  }
}

// Read only the selected bot’s incoming messages for an explicit admin preview.
// Do not persist the samples or send the admin any Telegram callback data.
export async function examples(client,state,botId){
  const bot=selectedBot(state,botId)
  const peer=await client.getEntity('@'+bot.username)
  if(!peer?.bot || String(peer.id)!==botId) throw new Problem('Bot identity changed. Sync again.',409)
  const recent=await client.getMessages(peer,{limit:40})
  const messages=recent.filter(m=>isBotMessage(m,botId)).map(m=>({
    text:m.message?.trim() || '',
    rows:(m.replyMarkup?.rows||[]).map(r=>r.buttons.map(b=>b.text || 'Telegram button'))
  })).filter(m=>m.text || m.rows.length).slice(0,15)
  return {messages,commands:(await botCommands(client,peer)).map(c=>c.label)}
}

export async function exchange(client,state,action,pause=sleep) {
  const bot=activeBot(state)
  if(!bot || state.chat.version!==action.version) throw new Problem('This chat has changed. Reload to continue.',409)
  const result=await exchangeRaw(client,state,action,pause,bot)
  return customize(result,state.displays?.[bot.id],bot)
}

async function exchangeRaw(client,state,action,pause,bot) {
  const peer=await client.getEntity('@'+bot.username)
  if(!peer?.bot || String(peer.id)!==state.chat.botId) throw new Problem('This bot is unavailable. The owner needs to sync again.',409)
  if(action.press) return callback(client,peer,state.chat,action.press,action.visitor,pause)
  const sent=action.photo
    ? await client.sendFile(peer,{file:action.photo,caption:action.text,forceDocument:false,
        formattingEntities:[],clearDraft:false,workers:2})
    : await client.sendMessage(peer,{message:validateMessage(action),formattingEntities:[],linkPreview:false,clearDraft:false})
  if(!Number.isSafeInteger(sent?.id) || sent.id<=0) throw new Problem('Delivery could not be confirmed. Avoid resending immediately.',502)
  const commands=action.menu ? botCommands(client,peer) : null
  let replies=[]
  for(const delay of [750,1000,1500,2000,2500,3000,4000,5000]){
    await pause(delay)
    const recent=await client.getMessages(peer,{limit:15,minId:sent.id})
    const next=selectReplies(recent,sent.id,state.chat.botId,state.chat.standalone)
    if(replies.length){
      if(next.length) replies=next
      break
    }
    replies=next
  }
  const result={replies:replies.map(m=>present(m,state.chat,action.visitor,sent.id))}
  if(commands) result.commands=await commands
  return result
}
