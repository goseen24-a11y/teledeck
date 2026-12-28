import {randomUUID} from 'node:crypto'
import {Problem} from './core.mjs'
import {identityFilter,cleanText,selectedBot,validateDisplay,visible,defaults} from './display.mjs'

export function saveDisplay(state,body){
  const {id}=selectedBot(state,body.botId)
  const settings=validateDisplay(body.settings)
  const displays={...state.displays}
  if(JSON.stringify(settings)===JSON.stringify(defaults)) delete displays[id]
  else displays[id]=settings
  if(JSON.stringify(displays).length>250000) throw new Problem('Clear unused customizations before adding more.')
  const chat=state.chat?.botId===id ? {...state.chat,version:randomUUID()} : state.chat
  return {...state,displays,chat}
}

// Apply rules after creating button tokens so Telegram row/column coordinates
// always refer to the original markup, including after a message edit.
export function customize(result,settings,bot={}){
  const {clean,reveals}=identityFilter(bot)
  const text=value=>clean(cleanText(value,settings))
  const allowed=b=>visible(settings,b.label) && ![b.label,b.href,b.value].some(reveals)
  const filter=rows=>rows.map(row=>row.filter(allowed)).filter(row=>row.length)
  function message(item){
    item.text=text(item.text)
    if(item.inline){
      item.inline=filter(item.inline)
      if(!item.inline.length) delete item.inline
    }
    if(item.keyboard){
      item.keyboard.rows=filter(item.keyboard.rows)
      item.keyboard.placeholder=text(item.keyboard.placeholder)
      if(!item.keyboard.rows.length) item.keyboard=null
    }
    return item
  }
  result.replies=result.replies.map(message)
  if(result.edit) message(result.edit)
  if(result.answer){
    result.answer.text=text(result.answer.text)
    if(reveals(result.answer.href)) delete result.answer.href
    if(!result.answer.text && !result.answer.href) delete result.answer
  }
  if(result.commands) result.commands=result.commands.filter(allowed)
    .map(c=>({...c,description:text(c.description)}))
  return result
}
