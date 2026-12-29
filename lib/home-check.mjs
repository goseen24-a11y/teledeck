import {home,frameStatus} from './browser.mjs'

// Browser frame load events alone cannot tell whether an external page
// displayed. These checks describe only the response from the server's network.
export async function inspectHome(request=fetch){
  try{
    const response=await request(home,{redirect:'manual',signal:AbortSignal.timeout(8000)})
    const status=response.status
    const header=name=>response.headers.get(name)||''
    const issue=frameStatus(status,header('x-frame-options'),header('content-security-policy'))
    const details={status,issue}
    if(status>=300 && status<400){
      const target=new URL(header('location'),home)
      details.redirect=target.hostname==='t.me'?'telegram':target.origin===new URL(home).origin?'same-site':'other'
      details.issue='Redirected by site'
    }
    if(!response.ok || issue || !/^text\/html\b/i.test(header('content-type'))){
      await response.body?.cancel()
      return details
    }
    // Only publish boolean integration hints. Never relay HTML, tokens or links.
    const reader=response.body.getReader()
    let size=0,head=''
    const decoder=new TextDecoder()
    try{
      while(size<65536){
        const {done,value}=await reader.read()
        if(done) break
        head+=decoder.decode(value.subarray(0,65536-size),{stream:true})
        size+=value.length
      }
    }finally{await reader.cancel()}
    return {...details,html:true,
      telegramSdk:/telegram-web-app\.js|Telegram\.WebApp|@telegram-apps\/sdk/i.test(head),
      telegramLaunchPrompt:/(?:open|launch|use|run|access|start) (?:the |this )?(?:mini ?app |app |page )?(?:via |in |on |from |through |inside )?telegram\b/i.test(head)}
  }catch{return {status:null,issue:'Check unavailable'}}
}
