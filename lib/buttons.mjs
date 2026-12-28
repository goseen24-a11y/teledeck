import {createHash,randomBytes} from 'node:crypto'
import {Problem} from './core.mjs'
import {seal,unseal} from './security.mjs'

const purpose='web-chat-button-v1'
const expired=()=>new Problem('This button has expired or changed. Ask the bot for a fresh menu.',409)

export function visitorCookie(req,res){
  const cookie=req.cookies?.td_chat
  if(typeof cookie==='string' && /^[a-f0-9]{48}$/.test(cookie)) return cookie
  const visitor=randomBytes(24).toString('hex')
  const secure=process.env.NODE_ENV==='production'?'; Secure':''
  res.setHeader('Set-Cookie','td_chat='+visitor+'; Path=/api/chat; HttpOnly; SameSite=Strict; Max-Age=86400'+secure)
  return visitor
}

export function webLink(value){
  if(typeof value!=='string' || value.length>2048) return null
  try {
    const url=new URL(value)
    if(!['http:','https:'].includes(url.protocol) || url.username || url.password) return null
    return url.href
  }catch{return null}
}

export function isBotMessage(m,id){
  return !!m && !m.out && String(m.senderId)===id && String(m.peerId?.userId)===id &&
    !m.replyTo?.replyToPeerId
}

// Bind a press to the exact message content and keyboard seen by this visitor.
// Neither callback bytes nor Telegram message IDs are accepted from the browser.
export function revision(m){
  const markup=m.replyMarkup
  const bytes=markup?.getBytes ? markup.getBytes() : JSON.stringify(markup??null)
  return createHash('sha256').update(JSON.stringify([m.message,m.editDate])).update(bytes).digest('hex')
}

export function readButton(token,visitor,version){
  if(typeof token!=='string' || !token || token.length>1500 || !visitor) throw expired()
  let ref
  try{ref=unseal(token,purpose)}catch{throw expired()}
  if(ref.visitor!==visitor || ref.version!==version || ref.expires<=Date.now()) throw expired()
  return ref
}

function kind(button){
  return button?.type?.className || button?.className
}

function callbackData(button){
  if(!['InlineButtonTypeCallback','KeyboardButtonCallback'].includes(kind(button))) return
  const type=button.type || button
  if(!type.requiresPassword && type.data instanceof Uint8Array) return type.data
}

export function checkedCallback(message,ref){
  if(!isBotMessage(message,ref.botId) || message.id!==ref.mid || revision(message)!==ref.rev ||
    message.replyMarkup?.className!=='ReplyInlineMarkup') throw expired()
  const button=message.replyMarkup.rows?.[ref.row]?.buttons?.[ref.col]
  const data=callbackData(button)
  if(!data) throw expired()
  return data
}

function describe(button,inline,makeToken){
  const type=button.type || button
  const label=button.text || 'Telegram button'
  const style=button.style
  const tone=style?.bgDanger?'danger':style?.bgSuccess?'success':style?.bgPrimary?'primary':''
  const base={label,tone}
  if(inline && callbackData(button)) return {...base,kind:'callback',token:makeToken()}
  switch(kind(button)){
    case 'ButtonTypeDefault':
    case 'KeyboardButton':
      if(!inline && (!button.type || kind(button)==='ButtonTypeDefault')) return {...base,kind:'text'}
      break
    case 'InlineButtonTypeUrl':
    case 'KeyboardButtonUrl': {
      const href=webLink(type.url)
      if(href) return {...base,kind:'link',href}
      break
    }
    case 'InlineButtonTypeCopy':
    case 'KeyboardButtonCopy':
      if(typeof type.copyText==='string') return {...base,kind:'copy',value:type.copyText}
      break
    case 'InlineButtonTypeDisabled':
      return {...base,kind:'disabled',reason:'Disabled by bot'}
  }
  // Contact, location, payment, auth, mini apps and other native Telegram actions
  // must never run with the account owner's identity on behalf of a visitor.
  return {...base,kind:'disabled',reason:'Unavailable in public chat'}
}

export function present(m,chat,visitor,rootId){
  const markup=m.replyMarkup
  const inline=markup?.className==='ReplyInlineMarkup'
  const reply=markup?.className==='ReplyKeyboardMarkup'
  const item={text:m.message?.trim() || (markup?.rows?.length?'':'The bot sent non-text content.')}
  if(inline || reply){
    const ref={visitor,version:chat.version,botId:chat.botId,mid:m.id,rootId,
      expires:Date.now()+30*60*1000,rev:revision(m)}
    const rows=markup.rows.map((line,row)=>line.buttons.map((b,col)=>
      describe(b,inline,()=>seal({...ref,row,col},purpose))
    )).filter(row=>row.length)
    if(inline) item.inline=rows
    else item.keyboard={rows,once:!!markup.singleUse,placeholder:markup.placeholder||''}
  }else if(markup?.className==='ReplyKeyboardHide') item.keyboard=null
  return item
}
