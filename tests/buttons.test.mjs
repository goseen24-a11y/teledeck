import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {Api} from 'teleproto'
import {present,readButton,visitorCookie,webLink} from '../lib/buttons.mjs'
import {exchange,prepareAction} from '../lib/chat.mjs'

process.env.SESSION_SECRET=randomBytes(32).toString('hex')
const version=randomUUID()
const state={step:'connected',bots:[{name:'Weather',id:'901',username:'WeatherBot'}],
  chat:{botId:'901',version,standalone:false}}
const visitor='a'.repeat(48)
const pause=async()=>{}
const payload=Buffer.from([0,154,131,255,6])
const button=(text,type)=>new Api.KeyboardInlineButton({text,type})
const markup=(rows)=>new Api.ReplyInlineMarkup({
  rows:rows.map(buttons=>new Api.KeyboardInlineButtonRow({buttons}))
})
const raw={id:53,senderId:901,peerId:new Api.PeerUser({userId:901}),replyToMsgId:52,message:'Pick a city',
  replyMarkup:markup([
    [button('Dhaka',new Api.InlineButtonTypeCallback({data:payload})),
      button('Open',new Api.InlineButtonTypeUrl({url:'https://example.org/help'}))],
    [button('Copy',new Api.InlineButtonTypeCopy({copyText:'hello'}))]
  ])}
const menu=()=>present(raw,state.chat,visitor,52)
const peer=new Api.InputPeerUser({userId:901,accessHash:92})
function client(){
  return {
    getEntity:async()=>({bot:true,id:901}),
    getInputEntity:async()=>peer,
    sendMessage:async()=>({id:52}),
    getMessages:async()=>[raw]
  }
}
test('A real Teleproto menu preserves rows and exposes no raw callback bytes',async()=>{
  const result=await exchange(client(),state,prepareAction({text:'/start',version},visitor),pause)
  const item=result.replies[0]
  assert.equal(item.text,'Pick a city')
  assert.deepEqual(item.inline.map(row=>row.map(b=>b.kind)),[['callback','link'],['copy']])
  assert.equal(item.inline[0][1].href,'https://example.org/help')
  assert.equal(item.inline[1][0].value,'hello')
  assert.ok(!JSON.stringify(item).includes(payload.toString('base64')))
  assert.ok(!Object.hasOwn(item.inline[0][0],'data'))
  assert.ok(!Object.hasOwn(item,'id'))
})
test('Callbacks use only the original Telegram button, show answers, edits and linked follow-ups',async()=>{
  let invoked=0
  const next={...raw,message:'Forecast',replyMarkup:markup([[button('Next',new Api.InlineButtonTypeCallback({data:Buffer.from('new')}))]])}
  const api=client()
  api.getMessages=async(_,opts)=>{
    if(opts.ids){assert.deepEqual(opts.ids,[53]);return [raw]}
    if(opts.limit===1) return [{id:66}]
    return [{...raw,id:69,message:'wrong',replyToMsgId:42},
      {...raw,id:68,message:'rain',replyToMsgId:53,replyMarkup:null},
      {...raw,id:65,message:'old'},next]
  }
  api.invoke=async(request,dc,options)=>{
    invoked++
    assert.equal(request.className,'messages.GetBotCallbackAnswer')
    assert.equal(request.msgId,53)
    assert.equal(request.peer,peer)
    assert.deepEqual(request.data,payload)
    assert.equal(options.maxRetryCount,0)
    request.getBytes()
    return new Api.messages.BotCallbackAnswer({message:'Done',alert:true,url:'javascript:alert(1)',cacheTime:0})
  }
  const action=prepareAction({button:menu().inline[0][0].token,version,mid:88,data:'forged'},visitor)
  const result=await exchange(api,state,action,pause)
  assert.equal(invoked,1)
  assert.deepEqual(result.answer,{text:'Done',alert:true,href:null})
  assert.equal(result.edit.text,'Forecast')
  assert.equal(result.edit.inline[0][0].label,'Next')
  assert.deepEqual(result.replies,[{text:'rain'}])
})
test('Stale, forged, changed and foreign buttons cannot trigger an action',async()=>{
  const token=menu().inline[0][0].token
  assert.throws(()=>readButton(token,'other',version),/expired/)
  assert.throws(()=>readButton(token,visitor,randomUUID()),/expired/)
  assert.throws(()=>readButton('xX'+token.slice(3),visitor,version),/expired/)
  assert.throws(()=>prepareAction({version,text:'/start',button:token},visitor))
  const action=prepareAction({button:token,version},visitor)
  for(const item of [null,{...raw,id:55},{...raw,senderId:90},{...raw,out:true},
    {...raw,message:'Changed'},{...raw,replyMarkup:null},
    {...raw,replyMarkup:markup([[button('Dhaka',new Api.InlineButtonTypeCallback({data:Buffer.from('other')}))]])}]){
    await assert.rejects(exchange({...client(),getMessages:async()=>[item]},state,action,pause),/expired/)
  }
  action.press.expires=0
  await assert.rejects(exchange(client(),state,action,pause),/changed/)
})
test('Typed keyboards support persistent and hidden buttons, native actions stay disabled',()=>{
  const keyboard=new Api.ReplyKeyboardMarkup({singleUse:true,placeholder:'Choose a city',rows:[
    new Api.KeyboardButtonRow({buttons:[
      new Api.KeyboardButton({text:'London',type:new Api.ButtonTypeDefault()}),
      new Api.KeyboardButton({text:'Phone',type:new Api.ButtonTypeRequestPhone()}),
      new Api.KeyboardButton({text:'GPS',type:new Api.ButtonTypeRequestGeoLocation()})
    ]})
  ]})
  const item=present({...raw,replyMarkup:keyboard},state.chat,visitor,52)
  assert.equal(item.keyboard.once,true)
  assert.equal(item.keyboard.placeholder,'Choose a city')
  assert.deepEqual(item.keyboard.rows[0].map(x=>x.kind),['text','disabled','disabled'])
  assert.equal(present({...raw,replyMarkup:new Api.ReplyKeyboardHide({})},state.chat,visitor,52).keyboard,null)
  const locked=markup([[button('Password',new Api.InlineButtonTypeCallback({data:payload,requiresPassword:true})),
    button('Pay',new Api.InlineButtonTypeBuy()),button('Sign in',new Api.InlineButtonTypeUrlAuth({buttonId:1,url:'https://example.org'}))]])
  const buttons=present({...raw,replyMarkup:locked},state.chat,visitor,52).inline[0]
  assert.ok(buttons.every(b=>b.kind==='disabled' && !b.token && !b.href))
  for(const url of ['file:///etc/passwd','data:text/html,test','javascript:alert(1)','https://name@bad.com','tg://login']) assert.equal(webLink(url),null)
})
test('A timeout still picks up an edited menu without retrying the callback',async()=>{
  let calls=0
  const api=client()
  api.getMessages=async()=>[calls?{...raw,replyMarkup:undefined,message:'Result'}:raw]
  api.invoke=async()=>{calls++;throw {errorMessage:'BOT_RESPONSE_TIMEOUT'}}
  const result=await exchange(api,state,prepareAction({button:menu().inline[0][0].token,version},visitor),pause)
  assert.equal(result.edit.text,'Result')
  assert.equal(calls,1)
})
test('Visitors keep a separate HTTP-only chat cookie',()=>{
  let header
  const res={setHeader:(_,v)=>header=v}
  const token=visitorCookie({cookies:{}},res)
  assert.match(header,/HttpOnly; SameSite=Strict/)
  assert.equal(visitorCookie({cookies:{td_chat:token}},res),token)
  assert.notEqual(visitorCookie({cookies:{}},res),token)
})
test('Published bot commands are loaded for the configured bot and sent without privileged actions',async()=>{
  const api=client()
  api.getEntity=async()=>new Api.User({id:901,accessHash:42,bot:true})
  api.invoke=async request=>{
    assert.equal(request.className,'users.GetFullUser')
    request.getBytes()
    return {fullUser:{id:901,botInfo:{commands:[
      {command:'help',description:'Help menu'},{command:'bad command'},{command:'temp',ephemeral:true}
    ]}}}
  }
  const result=await exchange(api,state,prepareAction({text:'/start',version,menu:true},visitor),pause)
  assert.deepEqual(result.commands,[{label:'/help',description:'Help menu'}])
})
