import {home,frameStatus} from '../../lib/browser.mjs'

// A cross-origin frame fires "load" even when a browser blocks its document.
// Check only the fixed homepage response headers. Never proxy page content,
// user-entered destinations, client cookies, or authentication information.
let check,expires=0
async function inspectHome(){
  try{
    const response=await fetch(home,{redirect:'manual',signal:AbortSignal.timeout(7000)})
    const status=frameStatus(response.status,response.headers.get('x-frame-options') || '',
      response.headers.get('content-security-policy') || '')
    await response.body?.cancel()
    return status
  }catch{return 'Check unavailable'}
}

export default async function homeStatus(req,res){
  if(req.method!=='GET') return res.status(405).end()
  if(!check || expires<Date.now()){
    check=inspectHome()
    expires=Date.now()+60000
  }
  res.setHeader('Cache-Control','public, max-age=30')
  return res.json({issue:await check})
}
