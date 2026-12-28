import test from 'node:test'
import assert from 'node:assert/strict'
import {telegram} from '../lib/telegram.mjs'

class FakeTelegram {
  session={save:() => ''}
  setLogLevel() {}
  async connect() {}
  async sendCode() {return {phoneCodeHash:'test'}}
  async invoke(request) {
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
