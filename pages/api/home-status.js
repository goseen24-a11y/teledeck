import {inspectHome} from '../../lib/home-check.mjs'

let check,expires=0
export default async function homeStatus(req,res){
  if(req.method!=='GET') return res.status(405).end()
  if(!check || expires<Date.now()){
    check=inspectHome()
    expires=Date.now()+60000
  }
  res.setHeader('Cache-Control','public, max-age=30')
  return res.json(await check)
}
