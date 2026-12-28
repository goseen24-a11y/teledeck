import test from 'node:test'
import assert from 'node:assert/strict'
import {Api} from 'teleproto'
import {telegram} from '../lib/telegram.mjs'
import {addToDirectory,parseUsername,resolveBot,readFolder,mergeDirectory,removeCustom} from '../lib/directory.mjs'
import {selectable,selectBots,fromUser} from '../lib/core.mjs'

function page(rows,count) {
  const users=rows.map(({id,username='Test'+id+'Bot',...fields})=>new Api.User({id,bot:true,accessHash:123,username,...fields}))
  const dialogs=rows.map(({id,pinned=false})=>new Api.Dialog({peer:new Api.PeerUser({userId:id}),topMessage:id+200,pinned}))
  const messages=dialogs.map(d=>({id:d.topMessage,peerId:d.peer,date:10000-d.topMessage}))
  const Type=count ? Api.messages.DialogsSlice : Api.messages.Dialogs
  return new Type({dialogs,messages,users,chats:[],count})
}
test('Scans short pages, pinned dialogs, and more than 100 chats. Ignores unrelated users.',async()=>{
  const pages=[
    page([{id:1,pinned:true},{id:2,bot:false}],104),
    page(Array.from({length:100},(_,i)=>({id:i+3})),104),
    page([{id:103,username:null,usernames:[{active:false,username:'stale'},{active:true,username:'activeBot'}]},{id:104,username:null}])
  ]
  pages[0].users.push({id:900,bot:true,username:'Unrelated'})
  const sent=[]
  const client={async invoke(request){
    request.getBytes()
    sent.push([request.folderId,request.offsetId,request.offsetDate,request.excludePinned])
    return pages.shift()
  }}
  const found=new Map()
  await readFolder(client,1,found)
  assert.deepEqual(sent,[[1,0,0,false],[1,202,9798,true],[1,302,9698,true]])
  assert.equal(found.size,103)
  assert.ok(found.has('1') && !found.has('2') && !found.has('900'))
  assert.equal(found.get('103').username,'activeBot')
  assert.equal(found.get('104').username,null)
  assert.equal(selectable(found.get('104')),false)
  assert.equal(selectBots([...found.values()],'@activebot','recent',[],false).length,1)
})
test('A repeated Telegram cursor cannot overwrite a complete list with a partial one',async()=>{
  await assert.rejects(readFolder({invoke:async()=>page([{id:55}],5)},0,new Map()),/repeated a page/)
})
test('Only accepts a single handle or Telegram profile link',()=>{
  for(const value of [' @ClockBot ','ClockBot','https://t.me/ClockBot/','t.me/ClockBot','https://telegram.me/ClockBot'])
    assert.equal(parseUsername(value),'ClockBot')
  for(const value of ['',{},'@@name','+880111111','t.me/name/123','https://example.org/Bot','t.me/Bot?start=x','a b'])
    assert.throws(()=>parseUsername(value))
})
const target={id:12,bot:true,firstName:'Watch',username:'ClockBot',usernames:[{username:'TimeBot',active:true}]}
const response={peer:{userId:12},users:[{id:13,bot:true,username:'WrongBot'},target]}
class Lookup {
  session={save:()=>''}
  async connect(){}
  setLogLevel(){}
  async destroy(){}
  async invoke(request){
    assert.equal(request.className,'contacts.ResolveUsername')
    assert.equal(request.username,'TimeBot')
    request.getBytes()
    return response
  }
}
test('Resolve without messaging, merge by stable ID and keep manual entries through sync',async()=>{
  const state={step:'connected',apiId:123,apiHash:'0'.repeat(32),bots:[],synced:10}
  const added=await telegram('addBot',{username:'@TimeBot'},state,Lookup)
  const bot=added.bots[0]
  assert.equal(bot.username,'ClockBot')
  assert.equal(bot.id,'12')
  assert.equal(added.synced,10)
  assert.ok(bot.manual)
  assert.equal(selectBots(added.bots,'TimeBot','recent',[],false).length,1)
  const original={...added,chat:{botId:'12'}}
  const kept=mergeDirectory(original,new Map())
  assert.deepEqual(kept.bots,[bot])
  assert.equal(kept.chat.botId,'12')
  assert.throws(()=>removeCustom(original,'12'))
  assert.deepEqual(removeCustom(added,'12').bots,[])
  const synced=mergeDirectory(original,new Map([['12',{...bot,username:'NewBot',date:44,inDialogs:true}]]))
  assert.equal(synced.bots.length,1)
  assert.equal(synced.bots[0].username,'NewBot')
  assert.equal(removeCustom({...original,...synced},'12').bots.length,1)
  assert.equal(addToDirectory(synced.bots,bot).length,1)
})
test('Username resolution excludes human accounts, channels and deleted bots',async()=>{
  for(const r of [{...response,peer:{channelId:12}},{...response,users:[{...target,bot:false}]},{...response,users:[{...target,deleted:true}]}])
    await assert.rejects(resolveBot({invoke:async()=>r},'ClockBot'),/active Telegram bot/)
  assert.equal(selectable({...fromUser(target),id:'93372553'}),false)
  assert.equal(selectable({...fromUser(target),id:'12',aliases:['BotFather']}),false)
})
