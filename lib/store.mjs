import {neon} from '@neondatabase/serverless'
import {randomUUID} from 'node:crypto'
import {Problem} from './core.mjs'
import {seal,unseal} from './security.mjs'

let ready
export async function database() {
  const sql=neon(process.env.DATABASE_URL)
  ready ??= sql.transaction([
    sql`CREATE TABLE IF NOT EXISTS teledeck_state (
      id int PRIMARY KEY CHECK(id=1), payload text,
      attempts int NOT NULL DEFAULT 0, window_start timestamptz DEFAULT now(),
      lease uuid, lease_until timestamptz)`,
    sql`INSERT INTO teledeck_state (id) VALUES (1) ON CONFLICT DO NOTHING`
  ]).catch(error=>{ready=null;throw error})
  await ready
  return sql
}

// Keep concurrent sync and login requests from using the same Telegram session.
// A crashed request cannot block the account indefinitely.
export async function withAccount(sql,update) {
  const lease=randomUUID()
  const [row]=update
    ? await sql`UPDATE teledeck_state SET lease=${lease},lease_until=now()+interval '3 minutes'
        WHERE id=1 AND (lease IS NULL OR lease_until<now()) RETURNING payload`
    : await sql`SELECT payload FROM teledeck_state WHERE id=1`
  if(!row) throw new Problem('An update is in progress. Try again shortly.',409)
  try {
    let state=row.payload ? unseal(row.payload) : {step:'setup'}
    const expired=state.expires && state.expires<Date.now()
    if(expired) state={step:'setup'}
    if(update) {
      if(!expired || !['code','password'].includes(update.action)) state=await update.run(state)
      if(state.step==='connected' && !state.profile) state.profile=randomUUID()
      const value=state.step==='setup' ? null : seal(state)
      const saved=await sql`UPDATE teledeck_state SET payload=${value},lease=null,lease_until=null
        WHERE id=1 AND lease=${lease} RETURNING id`
      if(!saved.length) throw new Problem('Session changed. Refresh and try again.',409)
    } else if(expired) {
      await sql`UPDATE teledeck_state SET payload=null WHERE id=1 AND payload=${row.payload} AND lease IS NULL`
    }
    const {step,account,bots,synced,profile,emailCode}=state
    return {step,account,bots,synced,profile,emailCode}
  } catch(error) {
    if(update) await sql`UPDATE teledeck_state SET lease=null,lease_until=null WHERE id=1 AND lease=${lease}`.catch(()=>{})
    throw error
  }
}
