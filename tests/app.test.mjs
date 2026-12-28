import test from 'node:test'
import assert from 'node:assert/strict'
import {credentials,fromUser,selectBots} from '../lib/core.mjs'
import {randomBytes} from 'node:crypto'
import {issue,valid,seal,unseal} from '../lib/security.mjs'

test('Phone, API ID and hash',()=>{
  const body={apiId:'123',hash:'a'.repeat(32),phone:'+880 1234567890'}
  assert.equal(credentials(body).phone,'+8801234567890')
  for(const field of Object.keys(body)) assert.throws(()=>credentials({...body,[field]:'bad'}))
})
test('Only bot details can appear in the directory',()=>{
  assert.equal(fromUser({username:'Human'}),null)
  assert.equal(fromUser({bot:true,username:'x/bad'}),null)
  const bot=fromUser({bot:true,username:'BotFather',firstName:'BotFather',phone:'private'})
  assert.deepEqual(bot,{username:'BotFather',name:'BotFather',verified:false})
  const bots=[bot,{name:'ABC',username:'OtherBot'}]
  assert.equal(selectBots(bots,'@botf','recent',[],false)[0],bot)
  assert.deepEqual(selectBots(bots,'','name',[],false),[bots[1],bot])
  assert.deepEqual(selectBots(bots,'','recent',['BotFather'],true),[bot])
})
test('Session encryption and admin cookie',()=>{
  process.env.SESSION_SECRET=randomBytes(32).toString('hex')
  process.env.ADMIN_PASSWORD=randomBytes(24).toString('hex')
  const payload={session:'secret'}
  const encrypted=seal(payload)
  assert.deepEqual(unseal(encrypted),payload)
  const altered=Buffer.from(encrypted,'base64')
  altered[altered.length-1]^=1
  assert.throws(()=>unseal(altered.toString('base64')))
  const token=issue()
  assert.ok(valid(token))
  assert.ok(!valid(token+'x'))
  process.env.ADMIN_PASSWORD='changed'
  assert.ok(!valid(token))
})
