import assert from 'node:assert/strict'
import test from 'node:test'
import {address,newTab,navigate,home,frameStatus,destination,googleHome,searchUrl,searchInfo,frameUrl} from '../lib/browser.mjs'

test('Only external HTTPS addresses without embedded credentials can be opened',()=>{
  assert.equal(address(' gmailfarmer.com/miniapp/ '),home)
  for(const value of ['http://example.com','data:text/html,hello','javascript:alert(1)','file:///etc','https://u:p@example.org', 'https://teledeck.test/admin','bad url']){
    assert.equal(address(value,'https://teledeck.test'),null)
  }
})
test('Browser tabs maintain separate address histories and reload the selected address',()=>{
  const original=newTab(1,home)
  const other=navigate(newTab(2),'https://example.com/')
  const back=navigate(other,-1)
  assert.equal(back.index,0)
  assert.equal(navigate(back,1).index,1)
  assert.deepEqual(navigate(back,home).entries,['',home])
  assert.deepEqual(navigate(original,0),{...original,revision:1})
  assert.deepEqual(original.entries,[home])
})
test('Home check distinguishes a denied response from a frame restriction',()=>{
  assert.equal(frameStatus(403,'SAMEORIGIN'),'HTTP 403')
  assert.equal(frameStatus(200,'deny'),'Embedding restricted')
  assert.equal(frameStatus(200,'',"default-src *; frame-ancestors 'self'"),'Embedding restricted')
  assert.equal(frameStatus(200,'','frame-ancestors https://site.example'),null)
})

test('Google homepage and searches use Google’s embedded page while other sites keep their URLs',()=>{
  for(const input of ['google.com','GOOGLE.COM','google','www.google.com','http://google.com/','https://www.google.com.bd']){
    assert.equal(destination(input),googleHome)
    assert.equal(frameUrl(destination(input)),'https://www.google.com/webhp?igu=1')
  }
  const result=new URL(frameUrl(destination('google.com/search?q=dhaka&hl=bn')))
  assert.equal(result.hostname,'www.google.com')
  assert.equal(result.searchParams.get('q'),'dhaka')
  assert.equal(result.searchParams.get('hl'),'bn')
  assert.equal(result.searchParams.get('igu'),'1')
  for(const url of [home,'https://google.com.example.org/','https://www.google.com/maps','https://example.org/news?a=1']){
    assert.equal(frameUrl(destination(url)),url)
  }
})
test('The address bar distinguishes Bengali and English queries from addresses and sensitive schemes',()=>{
  for(const query of ['ঢাকা শহর','weather','next.js docs','C++ & JS #tutorial','100% বাংলা']){
    const url=destination(query)
    assert.deepEqual(searchInfo(url),{engine:'Google',query})
    for(const engine of ['Bing','Wikipedia'])
      assert.deepEqual(searchInfo(searchUrl(query,engine)),{engine,query})
  }
  assert.equal(new URL(searchUrl('বাংলা','Wikipedia')).hostname,'bn.wikipedia.org')
  assert.equal(destination('example.org/a b'),'https://example.org/a%20b')
  for(const value of ['','javascript:alert(1)','data:text/html,x','ftp://example.com','person:pass@example.org','https://self.test/admin','//example.com','user@example.com','https://']){
    assert.equal(destination(value,'https://self.test'),null)
  }
})

import {inspectHome} from '../lib/home-check.mjs'

test('Mini app checks report redirects and HTTP errors without sharing target URLs',async()=>{
  const check=await inspectHome(async(url,options)=>{
    assert.equal(url,home)
    assert.equal(options.redirect,'manual')
    return Response.redirect('https://t.me/example?startapp=test')
  })
  assert.deepEqual(check,{status:302,issue:'Redirected by site',redirect:'telegram'})
  assert.deepEqual(await inspectHome(async()=>new Response('denied',{status:403})),{status:403,issue:'HTTP 403'})
})
test('Mini app hints never serve the upstream document or login data',async()=>{
  const check=await inspectHome(async()=>new Response('<script src="https://telegram.org/js/telegram-web-app.js"></script><div>Open in Telegram</div> private',{headers:{'Content-Type':'text/html'}}))
  assert.deepEqual(check,{status:200,issue:null,html:true,telegramSdk:true,telegramLaunchPrompt:true})
})

import {isMiniApp,isAppReady} from '../lib/browser.mjs'

test('Only the Gmail Farmer mini app route gets the launch screen',()=>{
  for(const url of [home,home.slice(0,-1),home+'?lang=bn']) assert.equal(isMiniApp(url),true)
  for(const url of ['',googleHome,'https://gmailfarmer.com.example.org/miniapp/','https://gmailfarmer.com/other']) assert.equal(isMiniApp(url),false)
})
test('Only a readiness event from the exact app window and origin reveals it automatically',()=>{
  const source={}
  const event={origin:'https://gmailfarmer.com',source,data:{eventType:'web_app_ready'}}
  assert.ok(isAppReady(event,source))
  assert.ok(isAppReady({...event,data:JSON.stringify(event.data)},source))
  assert.ok(!isAppReady(event,{}))
  assert.ok(!isAppReady({...event,origin:'https://another.example'},source))
  for(const data of [null,'bad','{}',{eventType:'iframe_ready'}])
    assert.ok(!isAppReady({...event,data},source))
})
