import {database,withAccount,reserveSend} from './store.mjs'
import {visitorCookie} from './buttons.mjs'
import {publicBot,prepareAction,exchange} from './chat.mjs'
import {telegram} from './telegram.mjs'
import {Problem} from './core.mjs'

export async function handleChat(req,res,upload){
  res.setHeader('Cache-Control','private, no-store')
  if(req.method!=='POST' && (upload || req.method!=='GET')) return res.status(405).end()
  const sending=req.method==='POST'
  if(sending && (req.headers['x-teledeck']!=='1' ||
     !req.headers['content-type']?.startsWith(upload?'multipart/form-data;':'application/json') ||
     req.headers['sec-fetch-site']==='cross-site')) return res.status(403).end()
  try{
    if(!process.env.DATABASE_URL || !(process.env.SESSION_SECRET?.length>=32) ||
       !(process.env.ADMIN_PASSWORD?.length>=16)) throw new Problem('Chat is offline.',503)
    let action
    if(sending){
      const visitor=visitorCookie(req,res)
      action=upload ? await upload(req,visitor) : prepareAction(req.body,visitor)
    }
    const sql=await database()
    const current=publicBot(await withAccount(sql))
    if(!sending) return res.json({bot:current})
    // Stale and unauthenticated guesses should never take the account lease.
    if(!current || current.version!==action.version) throw new Problem('Chat changed. Reload before sending.',409)
    let result
    await withAccount(sql,{action:'relay',run:async state=>{
      const bot=publicBot(state)
      if(!bot || bot.version!==action.version) throw new Problem('Chat changed. Reload before sending.',409)
      await reserveSend(sql)
      return telegram('relay',{},state,undefined,async client=>{
        result=await exchange(client,state,action)
      })
    }})
    return res.json(result)
  }catch(error){
    if(error instanceof Problem && [400,409,413,429].includes(error.status))
      return res.status(error.status).json({error:error.message})
    return res.status(503).json({error:sending?'Delivery or reply could not be confirmed. Please wait before trying again.':'Chat is temporarily unavailable.'})
  }
}
