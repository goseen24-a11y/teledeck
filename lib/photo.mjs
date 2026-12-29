import busboy from 'busboy'
import sharp from 'sharp'
import {Problem} from './core.mjs'
import {maxPhotoBytes,photoTypes,photoHint} from './photo-limits.mjs'

const maxBody=maxPhotoBytes+16384
const invalid=()=>new Problem(photoHint,400)
const tooLarge=()=>new Problem('Choose a photo up to 10 MB.',413)

// Untrusted filenames and paths are never used. Limit the whole request as
// well as each part, even when the client sends a chunked transfer.
async function multipart(req){
  if(Number(req.headers['content-length'])>maxBody) throw tooLarge()
  const fields=new Map(), chunks=[]
  let size=0, total=0, type, issue
  try{
    const parser=busboy({headers:req.headers,limits:{
      files:1,fields:3,parts:5,fieldSize:4096,fileSize:maxPhotoBytes+1
    }})
    const finished=new Promise(resolve=>{
      parser.on('error',()=>{issue=invalid();resolve()})
      parser.on('close',resolve)
    })
    for(const event of ['partsLimit','fieldsLimit','filesLimit']) parser.on(event,()=>{issue=invalid()})
    parser.on('field',(name,value,info)=>{
      if(!['text','version','menu'].includes(name) || fields.has(name) || info.valueTruncated) issue=invalid()
      else fields.set(name,value)
    })
    parser.on('file',(name,file,info)=>{
      type=info.mimeType
      if(name!=='photo' || !photoTypes.includes(type)) issue=invalid()
      file.on('error',()=>{issue=invalid()})
      file.on('limit',()=>{issue=tooLarge()})
      file.on('data',chunk=>{
        size+=chunk.length
        if(size>maxPhotoBytes) issue=tooLarge()
        if(!issue) chunks.push(chunk)
      })
    })
    for await(const chunk of req.iterator({destroyOnReturn:false})){
      total+=chunk.length
      if(total>maxBody || issue){
        parser.destroy()
        req.resume()
        throw total>maxBody ? tooLarge() : issue
      }
      parser.write(chunk)
    }
    parser.end()
    await finished
  }catch(error){
    throw error instanceof Problem ? error : invalid()
  }
  if(issue) throw issue
  if(!size || !type) throw invalid()
  return {bytes:Buffer.concat(chunks,size),type,fields}
}

export async function normalizePhoto(bytes,type){
  const format=type.split('/')[1]
  const signature=(format==='jpeg' && bytes[0]===255 && bytes[1]===216 && bytes[2]===255) ||
    (format==='png' && bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a') ||
    (format==='webp' && bytes.toString('latin1',0,4)==='RIFF' && bytes.toString('latin1',8,12)==='WEBP')
  if(!signature) throw invalid()
  try{
    const image=sharp(bytes,{limitInputPixels:50000000,failOn:'warning'})
    const meta=await image.metadata()
    const {width,height}=meta
    if(meta.format!==format || !width || !height || meta.pages>1) throw invalid()
    if(Math.max(width,height)>20*Math.min(width,height))
      throw new Problem('Crop the photo to an aspect ratio of 20:1 or less.')
    // Re-encode as a photo, apply EXIF orientation and discard metadata.
    const jpeg=await image.rotate().resize(2560,2560,{fit:'inside',withoutEnlargement:true})
      .flatten({background:'#fff'}).jpeg({quality:88}).toBuffer()
    if(jpeg.length>maxPhotoBytes) throw tooLarge()
    return new File([jpeg],'photo.jpg',{type:'image/jpeg'})
  }catch(error){
    if(error instanceof Problem) throw error
    throw new Problem('Could not read this photo. Choose a static image up to 50 megapixels.')
  }
}

let uploading=0
export async function readPhoto(req,visitor){
  if(uploading>=2) throw new Problem('Photo upload is busy. Please try again shortly.',429)
  uploading++
  try{
    const {bytes,type,fields}=await multipart(req)
    const version=fields.get('version')
    if(version?.length!==36) throw new Problem('Reload the page to check the current chat.',409)
    const text=(fields.get('text') || '').trim()
    if(text.length>1000) throw new Problem('Use a caption of up to 1,000 characters.')
    return {visitor,version,text,menu:fields.get('menu')==='true',photo:await normalizePhoto(bytes,type)}
  }finally{uploading--}
}
