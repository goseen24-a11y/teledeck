import test from 'node:test'
import assert from 'node:assert/strict'
import {Api} from 'teleproto'
import {telegram} from '../lib/telegram.mjs'

class FakeTelegram {
  session={save:() => ''}
  setLogLevel() {}
  async connect() {}
  async sendCode() {return {phoneCodeHash:'test'}}
  async invoke(request) {
    if (request.className==='messages.GetDialogs') {
      const items=[]
      for await(const entry of this.iterDialogs({folder:request.folderId})) if(entry.isUser) items.push(entry)
      const rows=items.map(item=>({...item,peer:new Api.PeerUser({userId:item.entity.id})}))
      return new Api.messages.Dialogs({
        dialogs:rows.map(row=>new Api.Dialog({peer:row.peer,topMessage:row.entity.id})),
        users:rows.map(row=>row.entity),chats:[],
        messages:rows.map(row=>({peerId:row.peer,id:row.entity.id,date:row.date}))
      })
    }
    if (request.className==='auth.SignIn') throw {errorMessage:'SESSION_PASSWORD_NEEDED'}
  }
  async destroy() {}
  async *iterDialogs({folder}) {
    const user={id:2,firstName:'News',bot:true,username:'NewsBot'}
    yield {isUser:true,entity:user,date:100}
    yield {isUser:true,entity:{id:4,firstName:'Person'},date:130}
    yield {isUser:false,entity:{id:5,username:'Channel'},date:145}
    if(folder===1) yield {isUser:true,entity:{...user,id:3,username:'ArchivedBot'},date:110}
  }
}
test('2FA challenge preserves only the credentials needed for the next step',async()=>{
  const pending=await telegram('send',{apiId:123,hash:'0'.repeat(32),phone:'+123456789'},{step:'setup'},FakeTelegram)
  assert.equal(pending.step,'code')
  const next=await telegram('code',{code:'12345'},pending,FakeTelegram)
  assert.equal(next.step,'password')
  assert.ok(!next.phone && !next.phoneCodeHash && !next.code)
})
test('Sync reads archived bot chats, deduplicates and orders them without messages',async()=>{
  const account={step:'connected',apiId:123,apiHash:'0'.repeat(32),account:'Test'}
  const sync=await telegram('sync',{},account,FakeTelegram)
  assert.deepEqual(sync.bots.map(bot=>bot.username),['ArchivedBot','NewsBot'])
  assert.deepEqual(await telegram('disconnect',{},sync,FakeTelegram),{step:'setup'})
})

test('A TCP failure retries with WebSocket before requesting a single login code',async()=>{
  const calls=[]
  class Retry extends FakeTelegram {
    constructor(session,id,hash,options){super();this.web=!!options.transport}
    async connect(){
      calls.push(this.web?'ws':'tcp')
      if(!this.web) throw Error('network unavailable')
    }
    async sendCode(){
      calls.push('send')
      return {phoneCodeHash:'test'}
    }
    async invoke(request){
      assert.equal(request.phoneCodeHash,'test')
      assert.equal(request.phoneCode,'12345')
      return {className:'auth.Authorization'}
    }
    async getMe(){return {id:123,firstName:'Owner'}}
  }
  const pending=await telegram('send',{apiId:123,hash:'0'.repeat(32),phone:'+123456789'},{step:'setup'},Retry)
  const account=await telegram('code',{code:'12345'},pending,Retry)
  assert.deepEqual(calls,['tcp','ws','send','ws'])
  assert.equal(account.step,'connected')
  assert.equal(account.account,'Owner')
  assert.equal(account.phoneCodeHash,undefined)
  assert.equal(account.phone,undefined)
})

test('A rejected Telegram code leaves the login challenge available for a retry', async()=>{
  class InvalidCode extends FakeTelegram {
    async invoke(){throw {errorMessage:'PHONE_CODE_INVALID'}}
  }
  const state={step:'code',apiId:123,apiHash:'0'.repeat(32),phone:'+123456789',phoneCodeHash:'retry'}
  await assert.rejects(()=>telegram('code',{code:'12345'},state,InvalidCode),/Incorrect code/)
  assert.equal(state.phoneCodeHash,'retry')
})
