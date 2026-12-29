export const home='https://gmailfarmer.com/miniapp/'

export function address(value,ownOrigin){
  const input=value.trim()
  if(!input || input.length>4096 || /[\x00-\x1f\\]/.test(input)) return null
  try{
    const url=new URL(/^[a-z][\w+.-]*:/i.test(input) ? input : 'https://'+input)
    if(url.protocol!=='https:' || url.username || url.password || !url.hostname.includes('.') ||
       url.origin===ownOrigin) return null
    return url.href
  }catch{return null}
}

export function newTab(id,url=''){
  return {id,entries:[url],index:0,revision:0}
}

export function navigate(tab,destination){
  const current=tab.entries[tab.index]
  let {entries,index}=tab
  if(typeof destination==='number'){
    index=Math.max(0,Math.min(entries.length-1,index+destination))
  }else if(destination!==current){
    entries=[...entries.slice(0,index+1),destination].slice(-100)
    index=entries.length-1
  }
  return {...tab,entries,index,revision:tab.revision+1}
}

export function frameStatus(status,xfo='',policy=''){
  if(status>=400) return 'HTTP '+status
  const rule=policy.split(';').map(s=>s.trim()).find(s=>/^frame-ancestors\s/i.test(s))
  if(rule && /^frame-ancestors\s+'(self|none)'$/i.test(rule)) return 'Embedding restricted'
  if(!rule && /^(SAMEORIGIN|DENY)$/i.test(xfo)) return 'Embedding restricted'
  return null
}

export const engines=['Google','Bing','Wikipedia']
export const googleHome='https://www.google.com/'
const googleHosts=new Set(['google.com','www.google.com','google.com.bd','www.google.com.bd'])

export function searchUrl(query,engine='Google'){
  const base=engine==='Wikipedia'
    ? 'https://'+(/[\u0980-\u09ff]/.test(query)?'bn':'en')+'.wikipedia.org/w/index.php'
    : engine==='Bing' ? 'https://www.bing.com/search' : googleHome+'search'
  const url=new URL(base)
  if(engine==='Wikipedia'){
    url.searchParams.set('search',query)
    url.searchParams.set('fulltext','1')
  }else url.searchParams.set('q',query)
  return url.href
}

export function searchInfo(value){
  if(!value) return null
  const url=new URL(value)
  const {hostname,pathname,searchParams}=url
  if(pathname==='/search' && searchParams.get('q')){
    if(googleHosts.has(hostname)) return {engine:'Google',query:searchParams.get('q')}
    if(hostname==='www.bing.com') return {engine:'Bing',query:searchParams.get('q')}
  }
  if(['bn.wikipedia.org','en.wikipedia.org'].includes(hostname) && pathname==='/w/index.php' && searchParams.get('search'))
    return {engine:'Wikipedia',query:searchParams.get('search')}
  return null
}

// Keep the user-facing URL separate from a provider's embeddable endpoint.
export function frameUrl(value){
  const url=new URL(value)
  if(googleHosts.has(url.hostname) && !url.port &&
    ['/', '/webhp', '/search'].includes(url.pathname)){
    url.hostname='www.google.com'
    if(url.pathname==='/') url.pathname=url.searchParams.get('q')?'/search':'/webhp'
    url.searchParams.set('igu','1')
  }
  return url.href
}

export function destination(value,ownOrigin){
  const input=value.trim()
  if(!input || input.length>4096 || /[\x00-\x1f\\]/.test(input)) return null
  if(/^google$/i.test(input)) return googleHome
  const isScheme=/^[a-z][\w+.-]*:/i.test(input)
  // Don't send malformed links, unsupported URL schemes or credentials to search.
  if(input.startsWith('/')) return null
  if(isScheme || /^[^\s/]*@/.test(input) ||
     (/^[^\s/?#]+\.[^\s/?#]+/.test(input) && !/\s/.test(input.split(/[/?#]/)[0]))){
    const link=address(input.replace(/^http:\/\//i,'https://'),ownOrigin)
    if(!link) return null
    const url=new URL(link)
    if(googleHosts.has(url.hostname) && !url.port && url.pathname==='/' && !url.search && !url.hash) return googleHome
    return link
  }
  return searchUrl(input)
}

export function isMiniApp(value){
  if(!value) return false
  const url=new URL(value)
  return url.origin===new URL(home).origin && /^\/miniapp\/?$/.test(url.pathname)
}

// This is a display hint only. Never supply Telegram session or launch data.
export function isAppReady(event,frame){
  if(!frame || event.source!==frame || event.origin!==new URL(home).origin) return false
  let data=event.data
  if(typeof data==='string'){
    if(data.length>4096) return false
    try{data=JSON.parse(data)}catch{return false}
  }
  return data?.eventType==='web_app_ready'
}
