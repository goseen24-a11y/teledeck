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
