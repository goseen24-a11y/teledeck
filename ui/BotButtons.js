import {useState} from 'react'
import {ArrowUpRight,Check,Copy,LoaderCircle,LockKeyhole} from 'lucide-react'

function Button({item,onPress,busy,pending}){
  const [copied,mark]=useState(false)
  const kind=item.kind
  const cls='botAction '+(item.tone ? 'tone-'+item.tone : '')
  async function copy(){
    try{
      await navigator.clipboard.writeText(item.value)
      mark(true)
      setTimeout(()=>mark(false),1700)
    }catch{ window.prompt('Copy this text',item.value) }
  }
  if(kind==='link') return <a className={cls} href={item.href} title={item.href}
    target="_blank" rel="noopener noreferrer nofollow"><span>{item.label}</span><ArrowUpRight/></a>
  if(kind==='copy') return <button className={cls} type="button" onClick={copy} title="Copy to clipboard">
    <span>{copied?'Copied':item.label}</span>{copied?<Check/>:<Copy/>}</button>
  if(!['text','callback'].includes(kind)) return <button className={cls+' nativeOnly'} type="button" disabled title={item.reason}>
    <LockKeyhole/><span>{item.label}<small>{item.reason}</small></span></button>
  return <button type="button" className={cls} disabled={busy} onClick={()=>onPress(item)}>
    {pending===item && <LoaderCircle className="spin"/>}<span>{item.label}</span>
  </button>
}

export default function BotButtons({rows,onPress,busy,pending}){
  return <div className="buttonRows">
    {rows.map((row,i)=><div key={i} className="buttonRow">
      {row.map((item,j)=><Button key={j+'-'+item.label} {...{item,onPress,busy,pending}}/>)}
    </div>)}
  </div>
}
