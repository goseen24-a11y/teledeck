import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {randomUUID} from 'node:crypto'
import sharp from 'sharp'
import {Api,client as sdk} from 'teleproto'
import {normalizePhoto,readPhoto} from '../lib/photo.mjs'
import {prepareAction,exchange} from '../lib/chat.mjs'
import {maxPhotoBytes} from '../lib/photo-limits.mjs'

const version=randomUUID()
const visitor='b'.repeat(48)
const state={step:'connected',bots:[{id:'12',username:'ImageBot'}],chat:{botId:'12',version}}
const image=(width=480,height=320)=>sharp({create:{width,height,channels:3,background:'#8655ec'}})
async function incoming(file,caption='',extra){
  const body=new FormData()
  body.set('version',version)
  body.set('text',caption)
  if(file) body.set('photo',file,'secret-name.jpg')
  if(extra) extra(body)
  const req=new Request('http://localhost/',{method:'POST',body})
  const stream=Readable.fromWeb(req.body)
  stream.headers=Object.fromEntries(req.headers)
  return stream
}
const upload=async (...args)=>readPhoto(await incoming(...args),visitor)
test('JPEG rotation, metadata removal, PNG, WebP and resizing',async()=>{
  const bytes=await image(3000,900).withMetadata({orientation:6}).jpeg().toBuffer()
  const file=await normalizePhoto(bytes,'image/jpeg')
  assert.equal(file.name,'photo.jpg')
  assert.equal(file.type,'image/jpeg')
  const meta=await sharp(Buffer.from(await file.arrayBuffer())).metadata()
  assert.equal(meta.height,2560)
  assert.equal(meta.width,768)
  assert.equal(meta.exif,undefined)
  for(const format of ['png','webp']){
    const photo=await normalizePhoto(await image()[format]().toBuffer(),'image/'+format)
    assert.equal(photo.type,'image/jpeg')
  }
})
test('Multipart captions and uploads reject invalid, duplicate, oversized or mixed actions',async()=>{
  const file=new Blob([await image().png().toBuffer()],{type:'image/png'})
  const item=await upload(file,'  হ্যালো  ',form=>form.set('menu','true'))
  assert.equal(item.text,'হ্যালো')
  assert.equal(item.menu,true)
  assert.equal(item.visitor,visitor)
  assert.equal(item.version,version)
  assert.equal((await upload(file)).text,'')
  await assert.rejects(upload(null))
  await assert.rejects(upload(file,'',form=>form.append('photo',file)))
  await assert.rejects(upload(file,'',form=>form.set('button','mixed')))
  await assert.rejects(upload(file,'a'.repeat(1001)))
  await assert.rejects(upload(new Blob(['<svg/>'],{type:'image/png'})))
  await assert.rejects(upload(new Blob([Buffer.alloc(maxPhotoBytes+1)],{type:'image/png'})),{status:413})
  await assert.rejects(normalizePhoto(await image(500,10).jpeg().toBuffer(),'image/jpeg'),/Crop/)
  assert.throws(()=>prepareAction({version,text:'test',photo:'https://example.org/photo.jpg'},visitor))
})
test('Teleproto creates an uploaded photo, sends the caption to the selected bot, then matches replies',async()=>{
  const pic=new Blob([await image().jpeg().toBuffer()],{type:'image/jpeg'})
  const action=await upload(pic,'**ছবি**')
  const peer=new Api.InputPeerUser({userId:12,accessHash:21})
  const sent=[],parts=[]
  const client={
    getEntity:async name=>{assert.equal(name,'@ImageBot');return {bot:true,id:12}},
    getInputEntity:async()=>peer,
    session:{dcId:1},
    _files:{
      maxPartSize:524288,maxUploadParts:async()=>4000,
      manager:()=>({register(c){c.resource.limit=524288},unregister(){},update(){}}),
      async run(kind,dc,create){
        const req=create()
        assert.equal(req.className,'upload.SaveFilePart')
        parts.push(req.bytes)
        return true
      }
    },
    buildReplyMarkup:()=>undefined,
    async invoke(req){
      assert.equal(req.className,'messages.SendMedia')
      assert.equal(req.media.className,'InputMediaUploadedPhoto')
      assert.equal(req.media.file.name,'photo.jpg')
      assert.equal(req.peer,peer)
      assert.equal(req.message,'**ছবি**')
      assert.deepEqual(req.entities,[])
      req.getBytes()
      sent.push(req)
      return {}
    },
    _getResponseMessage:()=>({id:70}),
    sendFile(entity,options){return sdk.uploads.sendFile(this,entity,options)},
    getMessages:async(_,opts)=>{
      assert.equal(opts.minId,70)
      return [{id:71,senderId:12,peerId:{userId:12},message:'Received',replyToMsgId:70}]
    }
  }
  const result=await exchange(client,state,action,async()=>{})
  assert.deepEqual(result,{replies:[{text:'Received'}]})
  assert.equal(sent.length,1)
  assert.deepEqual(Buffer.concat(parts),Buffer.from(await action.photo.arrayBuffer()))
  await assert.rejects(exchange(client,state,{...action,version:randomUUID()}),/changed/)
  assert.equal(sent.length,1)
})
