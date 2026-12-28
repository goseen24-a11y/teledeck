import {randomUUID} from 'node:crypto'
import {Problem} from './core.mjs'
import {cleanText,selectedBot,validateDisplay,visible,defaults} from './display.mjs'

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
export function customize(result,settings){
  if(!settings) return result
  const filter=rows=>rows.map(row=>row.filter(b=>visible(settings,b.label))).filter(row=>row.length)
  function message(item){
    item.text=cleanText(item.text,settings)
    if(item.inline){
      item.inline=filter(item.inline)
      if(!item.inline.length) delete item.inline
    }
    if(item.keyboard){
      item.keyboard.rows=filter(item.keyboard.rows)
      item.keyboard.placeholder=cleanText(item.keyboard.placeholder,settings)
      if(!item.keyboard.rows.length) item.keyboard=null
    }
    return item
  }
  result.replies=result.replies.map(message)
  if(result.edit) message(result.edit)
  if(result.answer){
    result.answer.text=cleanText(result.answer.text,settings)
    if(!result.answer.text && !result.answer.href) delete result.answer
  }
  if(result.commands) result.commands=result.commands.filter(c=>visible(settings,c.label))
    .map(c=>({...c,description:cleanText(c.description,settings)}))
  return result
}
