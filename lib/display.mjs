import {Problem,selectable} from './core.mjs'

export const defaults={
  welcome:'',info:'',compact:false,showWelcome:false,onlyButtons:false,buttons:[],onlyLines:false,lines:[],edits:[]
}

export function selectedBot(state,id){
  const bot=state.step==='connected' && state.bots.find(b=>b.id===id)
  if(!selectable(bot)) throw new Problem('Select an available bot first.',409)
  return bot
}

export const keyFor=value=>value.trim().normalize('NFC').toLowerCase()
export function listed(list,value){
  const key=keyFor(value)
  return list.some(item=>keyFor(item)===key)
}
export function visible(settings,label){
  return !settings || listed(settings.buttons,label)===settings.onlyButtons
}

export function cleanText(text,settings){
  if(!settings || !text) return text
  const {lines,onlyLines,edits}=settings
  if(lines.length || onlyLines){
    const terms=lines.map(keyFor)
    text=text.split(/\r?\n/).filter(line=>{
      const key=keyFor(line)
      return terms.some(term=>key.includes(term))===onlyLines
    }).join('\n')
  }
  for(const {find,replace} of edits){
    if(!find) continue
    // Bound expansion even for repeated single-character replacements.
    const parts=text.split(find)
    if(parts.length===1) continue
    const output=[]
    let remaining=8192
    for(const [i,part] of parts.entries()){
      const chunk=((i?replace:'')+part).slice(0,remaining)
      output.push(chunk)
      remaining-=chunk.length
      if(!remaining) break
    }
    text=output.join('')
  }
  return text.trim()
}

export function validateDisplay(data){
  if(!data || typeof data!=='object' || Array.isArray(data)) throw new Problem('Invalid display settings.')
  function string(value,max){
    if(typeof value!=='string' || value.length>max) throw new Problem('Check the length of your display text.')
    return value
  }
  function list(items){
    if(!Array.isArray(items) || items.length>120) throw new Problem('Use up to 120 entries per list.')
    return [...new Set(items.map(v=>string(v,256).trim()).filter(Boolean))]
  }
  if(!Array.isArray(data.edits) || data.edits.length>12) throw new Problem('Use up to 12 edits.')
  for(const key of ['onlyButtons','onlyLines','compact']){
    if(typeof data[key]!=='boolean') throw new Problem('Invalid display option.')
  }
  const settings={
    welcome:string(data.welcome,500).trim(),info:string(data.info,300).trim(),compact:data.compact,
    showWelcome:data.showWelcome===true,
    onlyButtons:data.onlyButtons,buttons:list(data.buttons),
    onlyLines:data.onlyLines,lines:list(data.lines),
    edits:data.edits.map(item=>{
      const find=string(item?.find,4096)
      if(!find.trim()) throw new Problem('Enter the original text for each edit.')
      return {find,replace:string(item.replace,1000)}
    })
  }
  if(settings.onlyLines && !settings.lines.length) throw new Problem('Add a phrase to keep or choose “Hide matching lines”.')
  if(JSON.stringify(settings).length>16000) throw new Problem('Shorten the display settings for this bot.')
  return settings
}

// Match direct Telegram references and standalone name headings without
// deleting ordinary words inside a reply just because the bot has a short name.
export function identityFilter(bot){
  const handles=[bot.username,...(bot.aliases||[])].filter(h=>typeof h==='string' && /^[a-z0-9_]{1,32}$/i.test(h))
  const name=keyFor(bot.name || '')
  const handlePattern=handles.length ? new RegExp(
    '(?<![a-z0-9_])(?:(?:https?://)?(?:t\\.me|telegram\\.me)/|@)?(?:'+handles.join('|')+')(?![a-z0-9_])(?:\\?[^\\s]*)?', 'gi'
  ) : null
  function clean(value){
    if(!value) return value
    const stripped=handlePattern ? value.replace(handlePattern,'') : value
    return stripped.split('\n').filter(line=>!name || keyFor(line)!==name).join('\n').trim()
  }
  function reveals(value){
    if(!value) return false
    let decoded=value
    try{decoded=decodeURIComponent(value)}catch{}
    return clean(decoded)!==decoded.trim()
  }
  return {clean,reveals}
}
