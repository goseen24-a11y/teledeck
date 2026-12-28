export class Problem extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
export function credentials(body) {
  const apiId = Number(body.apiId)
  const apiHash = String(body.hash || '').trim()
  const phone = String(body.phone || '').replace(/[\s()-]/g, '')
  if (!Number.isInteger(apiId) || apiId < 1 || apiId > 2147483647)
    throw new Problem('Enter a valid numeric API ID.')
  if (!/^[a-f0-9]{32}$/i.test(apiHash)) throw new Problem('API hash must have 32 hexadecimal characters.')
  if (!/^\+[1-9]\d{6,14}$/.test(phone)) throw new Problem('Include your country code, for example +880…')
  return {apiId, apiHash, phone}
}
export function fromUser(user) {
  if (!user?.bot || !user.username || !/^[a-z0-9_]{3,32}$/i.test(user.username)) return null
  return {username:user.username, name:user.firstName || user.username, verified:!!user.verified}
}
export function selectBots(bots,query,sort,favorites,onlyFavorites) {
  const q = query.trim().toLowerCase().replace(/^@/,'')
  const result = bots.filter(b => (!onlyFavorites || favorites.includes(b.username)) &&
    (b.name+' '+b.username).toLowerCase().includes(q))
  if (sort==='name') result.sort((a,b)=>a.name.localeCompare(b.name))
  if (sort==='reverse') result.sort((a,b)=>b.name.localeCompare(a.name))
  return result
}

export function selectable(bot) {
  return !!bot && /^\d+$/.test(bot.id) && bot.id!=='93372553' &&
    !['botfather','wallet','premiumbot'].includes(bot.username.toLowerCase())
}
