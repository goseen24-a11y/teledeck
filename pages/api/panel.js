import {database,withAccount} from '../../lib/store.mjs'
import {equal,issue,valid} from '../../lib/security.mjs'
import {Problem} from '../../lib/core.mjs'
import {removeCustom} from '../../lib/directory.mjs'
import {saveDisplay} from '../../lib/customize.mjs'
import {configureChat,examples} from '../../lib/chat.mjs'
import {telegram} from '../../lib/telegram.mjs'

export const config = {api:{bodyParser:{sizeLimit:'72kb'}}}
function cookie(res,value) {
  const secure = process.env.NODE_ENV==='production' ? '; Secure' : ''
  res.setHeader('Set-Cookie','td_admin='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(value?28800:0)+secure)
}
export default async function panel(req,res) {
  res.setHeader('Cache-Control','private, no-store')
  if(req.method!=='POST' || req.headers['x-teledeck']!=='1' ||
     !req.headers['content-type']?.startsWith('application/json') ||
     req.headers['sec-fetch-site']==='cross-site') return res.status(403).end()
  const {ADMIN_PASSWORD,SESSION_SECRET,DATABASE_URL}=process.env
  if(!DATABASE_URL || !(ADMIN_PASSWORD?.length>=16) || !(SESSION_SECRET?.length>=32))
    return res.status(503).json({step:'config',error:'Set DATABASE_URL, ADMIN_PASSWORD (16+ characters) and SESSION_SECRET (32+ characters) on the server.'})
  const {action}=req.body || {}
  try {
    if(action==='logout') {
      cookie(res,'')
      return res.json({step:'login'})
    }
    if(action==='login') {
      const sql=await database()
      const [record]=await sql`UPDATE teledeck_state SET
        attempts=CASE WHEN window_start < now()-interval '10 minutes' THEN 1 ELSE attempts+1 END,
        window_start=CASE WHEN window_start < now()-interval '10 minutes' THEN now() ELSE window_start END
        WHERE id=1 RETURNING attempts`
      if(record.attempts>10) throw new Problem('Too many attempts. Wait 10 minutes.',429)
      if(typeof req.body.password!=='string' || !equal(req.body.password,ADMIN_PASSWORD))
        throw new Problem('Incorrect admin password.',401)
      await sql`UPDATE teledeck_state SET attempts=0 WHERE id=1`
      cookie(res,issue())
    } else if(!valid(req.cookies.td_admin)) return res.status(401).json({step:'login'})
    const sql=await database()
    let samples
    const view=await withAccount(sql,['login','status'].includes(action) ? null : {
      action, run:state=>{
        if(action==='saveDisplay') return saveDisplay(state,req.body)
        if(action==='previewDisplay') return telegram('relay',{},state,undefined,async client=>{
          samples=await examples(client,state,req.body.botId)
        })
        if(action==='removeBot') return removeCustom(state,req.body.botId)
        if(['enableChat','disableChat'].includes(action)) return configureChat(state,req.body)
        return telegram(action,req.body,state)
      }
    })
    return res.json(samples ? {samples} : view)
  } catch(error) {
    if(error instanceof Problem) return res.status(error.status).json({error:error.message})
    return res.status(500).json({error:'Check the Neon connection and session key on the server.'})
  }
}
