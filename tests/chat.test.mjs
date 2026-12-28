import test from 'node:test'
import assert from 'node:assert/strict'
import {configureChat,exchange,publicBot,selectReplies,validateMessage} from '../lib/chat.mjs'
import {telegram} from '../lib/telegram.mjs'
const initial={step:'connected',session:'private',phone:'hidden',account:'owner',bots:[
  {id:'12',username:'ClockBot',name:'Clock',date:1},
  {id:'13',username:'AnotherBot',name:'Other'},
  {id:'93372553',username:'BotFather',name:'BotFather'}
]}
const choice={action:'enableChat',botId:'12',accept:true}
const enabled=configureChat(initial,choice)
const next=configureChat(initial,{...choice,botId:'13'})
const body={version:enabled.chat.version,text:' /start ',botId:'13',peer:'me'}
const incoming={id:11,message:'answer',senderId:12,peerId:{userId:12},replyToMsgId:10}
test('Sharing is off by default and never discloses account or other chat details',()=>{
  assert.equal(publicBot(initial),null)
  assert.deepEqual(publicBot(enabled),{name:'Clock',username:'ClockBot',verified:false,version:body.version})
  assert.equal(publicBot(configureChat(enabled,{action:'disableChat'})),null)
  assert.equal(publicBot({...enabled,bots:[]}),null)
})
test('Only an acknowledged, synced bot may be selected',()=>{
  for(const overrides of [{botId:'unlisted'},{accept:false},{botId:'93372553'}])
    assert.throws(()=>configureChat(initial,{...choice,...overrides}))
  assert.throws(()=>configureChat({step:'login'},choice))
})
test('Visitors cannot change the recipient or send formatted links via the SDK',async()=>{
  const bot={id:12,bot:true}
  const client={
    async getEntity(name){assert.equal(name,'@ClockBot');return bot},
    async sendMessage(peer,opts){
      assert.equal(peer,bot)
      assert.deepEqual(opts,{message:'/start',linkPreview:false,clearDraft:false,formattingEntities:[]})
      return {id:10}
    },
    async getMessages(peer,opts){
      assert.equal(peer,bot)
      assert.equal(opts.minId,10)
      return [incoming,{...incoming,id:5,message:'old'}]
    }
  }
  assert.deepEqual(await exchange(client,enabled,body,async()=>{}),{replies:[{text:'answer'}]})
  for(const other of [next, initial]) await assert.rejects(exchange(client,other,body),/changed/)
  for(const entity of [{id:99,bot:true},{id:12,bot:false}])
    await assert.rejects(exchange({...client,getEntity:async()=>entity},enabled,body),/unavailable/)
})
test('Only new, matching, incoming replies are shown by default',()=>{
  const batch=[{id:1},{replyToMsgId:9},{out:true},{senderId:3},{peerId:{userId:2}},
    {replyTo:{replyToPeerId:{userId:3}}},{replyToMsgId:null}].map(overrides=>({...incoming,...overrides}))
  assert.deepEqual(selectReplies(batch,10,'12',false),[])
  const free={...incoming,replyToMsgId:null}
  assert.deepEqual(selectReplies([free],10,'12',true),[free])
  assert.deepEqual(selectReplies([free,{id:13,out:true}],10,'12',true),[])
})
test('Message length, content type and stale chat are validated',async()=>{
  for(const text of [null,3,{},' ','a'.repeat(1001)]) assert.throws(()=>validateMessage({...body,text}))
  assert.throws(()=>validateMessage({text:'Hi'}))
  await assert.rejects(telegram('relay',{},enabled),/session changed/)
})
