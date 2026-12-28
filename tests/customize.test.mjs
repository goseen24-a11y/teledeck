import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {cleanText,defaults,visible,validateDisplay} from '../lib/display.mjs'
import {saveDisplay,customize} from '../lib/customize.mjs'
import {configureChat,examples,exchange,publicBot} from '../lib/chat.mjs'
import {checkedCallback,readButton} from '../lib/buttons.mjs'
import {seal,unseal} from '../lib/security.mjs'

process.env.SESSION_SECRET=randomBytes(32).toString('hex')
const base={step:'connected',bots:[{id:'12',username:'ClockBot'},{id:'13',username:'OtherBot'}],
  chat:{botId:'12',standalone:true,version:randomUUID()}}
const visitor='a'.repeat(48)
const save=(settings,botId='12',state=base)=>saveDisplay(state,{settings:{...defaults,...settings},botId})
const data=Buffer.from('real')
const incoming={id:11,message:'Status: Ready\nJoin us',senderId:12,peerId:{userId:12},replyToMsgId:10,
  replyMarkup:{className:'ReplyInlineMarkup',rows:[{buttons:[
    {className:'KeyboardButtonUrl',text:'Join',url:'https://example.org'},
    {className:'KeyboardButtonCallback',text:'Next',data}
  ]}]}}
const client={getEntity:async()=>({id:12,bot:true}),getMessages:async()=>[incoming],sendMessage:async()=>({id:10})}

test('Saving display rules rotates only the affected chat and keeps rules private across bot switches',()=>{
  const state=unseal(seal(save({welcome:'   হ্যালো ',info:'News',compact:true,buttons:['/START','secret']})))
  assert.notEqual(state.chat.version,base.chat.version)
  assert.equal(state.chat.standalone,true)
  assert.deepEqual(publicBot(state),{version:state.chat.version,hideStart:true})
  const other=save({welcome:'Other',showWelcome:true},'13',state)
  assert.equal(other.chat.version,state.chat.version)
  const change=id=>configureChat(other,{action:'enableChat',accept:true,botId:id})
  assert.equal(publicBot(change('13')).welcome,'Other')
  assert.equal(publicBot(change('12')).welcome,undefined)
  assert.deepEqual(save({},'12',state).displays,{})
  assert.throws(()=>save({},'777'))
  assert.throws(()=>save({},'12',{...state,step:'setup'}))
})
test('Rules support important lines, removing promotions, Bengali and exact literal text edits',()=>{
  const filter={...defaults,lines:['যোগ দিন','promo'],edits:[{find:'Balance:',replace:'বাকি $&'}]}
  const text='PROMO offer\r\nBalance: 123\nএখানে যোগ দিন'
  assert.equal(cleanText(text,filter),'বাকি $& 123')
  assert.equal(cleanText(text,{...filter,onlyLines:true}),'PROMO offer\nএখানে যোগ দিন')
  assert.equal(cleanText(text,{...filter,lines:['promo','balance','যোগ দিন']}),'')
  assert.equal(cleanText('a'.repeat(4000),{...defaults,edits:[{find:'a',replace:'a'.repeat(1000)}]}).length,8192)
  assert.ok(visible({...defaults,buttons:['👋 HELP'],onlyButtons:true},' 👋 Help '))
  assert.ok(!visible({...defaults,buttons:['Help']},'help'))
  assert.ok(visible({...defaults,buttons:['Help']},'Helper'))
})
test('Filtered results omit hidden controls, callback data, and hidden text while preserving Telegram coordinates',async()=>{
  const state=save({buttons:['join'],lines:['join'],edits:[{find:'Status:',replace:'Order:'}]})
  const result=await exchange(client,state,{text:'hi',version:state.chat.version,visitor},async()=>{})
  assert.doesNotMatch(JSON.stringify(result),/Join|example\.org|Status:/)
  const [message]=result.replies
  assert.equal(message.text,'Order: Ready')
  assert.equal(message.inline[0].length,1)
  const ref=readButton(message.inline[0][0].token,visitor,state.chat.version)
  assert.equal(ref.col,1)
  assert.deepEqual(checkedCallback(incoming,ref),data)
  await assert.rejects(exchange(client,state,{version:base.chat.version},async()=>{}),/changed/)
})
test('Edits, notifications, keyboards and commands follow the same display rules',()=>{
  const item={text:'Ad',keyboard:{rows:[[{label:'Donate'}]],placeholder:'Ad'}}
  const result=customize({replies:[item],edit:{text:'Ad',inline:[[{label:'Donate'}]]},
    commands:[{label:'/help',description:'Ad'},{label:'/private'}],answer:{text:'Ad'}},
    {...defaults,onlyButtons:true,buttons:['/help'],lines:['Ad']})
  assert.deepEqual(result,{replies:[{text:'',keyboard:null}],edit:{text:''},commands:[{label:'/help',description:''}]})
})
test('Admin samples exclude outgoing and unrelated messages and never expose button payloads',async()=>{
  const sample=await examples({...client,getMessages:async()=>[incoming,{...incoming,out:true},{...incoming,senderId:13}]},base,'12')
  assert.deepEqual(sample,{messages:[{text:incoming.message,rows:[['Join','Next']]}],commands:[]})
  await assert.rejects(examples(client,base,'13'),/identity/)
  await assert.rejects(examples(client,base,'unknown'),/available/)
})
test('Invalid and oversized rules fail without overwriting saved settings',()=>{
  for(const invalid of [{buttons:'x'},{lines:[3]},{edits:[{find:'',replace:'x'}]},
    {welcome:'x'.repeat(501)},{onlyLines:true},{onlyButtons:'no'},{buttons:Array(121).fill('hi')}]){
    assert.throws(()=>validateDisplay({...defaults,...invalid}))
  }
})
test('Public output omits identity metadata, old banners, name headings and direct handle links',async()=>{
  const bot={...base.bots[0],name:'Clock Tools',aliases:['TimeHelperBot'],verified:true}
  const state={...base,bots:[bot],displays:{12:{...defaults,welcome:'Old greeting',info:'Private banner'}}}
  assert.deepEqual(publicBot(state),{version:state.chat.version})
  const result=await exchange({...client,getMessages:async()=>[{...incoming,
    message:'Clock Tools\nTime: 4pm\n@CLOCKBOT',replyMarkup:{className:'ReplyInlineMarkup',rows:[{buttons:[
      {className:'KeyboardButtonUrl',text:'Visit',url:'https://t.me/timehelperbot?start=here'},
      {className:'KeyboardButtonCopy',text:'Copy',copyText:'@ClockBot'},
      {className:'KeyboardButtonUrl',text:'Docs',url:'https://example.org'}
    ]}]}}]},state,{text:'hi',version:state.chat.version,visitor},async()=>{})
  assert.equal(result.replies[0].text,'Time: 4pm')
  assert.deepEqual(result.replies[0].inline[0].map(b=>b.label),['Docs'])
  assert.doesNotMatch(JSON.stringify(result),/Clock Tools|ClockBot|TimeHelperBot/i)
})
