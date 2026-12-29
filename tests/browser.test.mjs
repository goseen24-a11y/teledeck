import assert from 'node:assert/strict'
import test from 'node:test'
import {address,newTab,navigate,home,frameStatus} from '../lib/browser.mjs'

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
