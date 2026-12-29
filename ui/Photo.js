import {useEffect,useState} from 'react'

// Object URLs are local to this tab. Release them when a preview is replaced,
// an upload is cancelled or the visitor leaves the chat.
export default function Photo({file,preview=false}){
  const [url,set]=useState('')
  useEffect(()=>{
    const src=URL.createObjectURL(file)
    set(src)
    return ()=>URL.revokeObjectURL(src)
  },[file])
  return url ? <img src={url} alt={preview?'Photo preview':'Your photo'} decoding="async"/> : null
}
