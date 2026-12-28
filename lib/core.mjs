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
  if (!user?.bot) return null
  const candidates=[user.username,...(user.usernames||[]).filter(u=>u.active).map(u=>u.username)]
  const handles=[...new Set(candidates.filter(n=>typeof n==='string' && /^[a-z0-9_]{1,32}$/i.test(n)))]
  const username=user.deleted ? null : handles[0] || null
  if(!username && user.id==null) return null
  return {username,name:user.firstName || username || 'Unavailable bot',verified:!!user.verified,
    ...(handles.length>1 ? {aliases:handles.slice(1)} : {})}
}

export function favoriteKey(bot) {
  return bot.username || 'id:'+bot.id
}
export function selectBots(bots,query,sort,favorites,onlyFavorites) {
  const q = query.trim().toLowerCase().replace(/^@/,'')
  const result = bots.filter(b => (!onlyFavorites || favorites.includes(favoriteKey(b))) &&
    [b.name,b.username,b.id,...(b.aliases||[])].join(' ').toLowerCase().includes(q))
  if (sort==='name') result.sort((a,b)=>a.name.localeCompare(b.name))
  if (sort==='reverse') result.sort((a,b)=>b.name.localeCompare(a.name))
  return result
}

export function unavailableReason(bot) {
  if(!bot || !/^\d+$/.test(bot.id)) return 'Sync to refresh'
  if(!bot.username) return 'No public username'
  if(bot.id==='93372553' || [bot.username,...(bot.aliases||[])].some(n=>['botfather','wallet','premiumbot'].includes(n.toLowerCase())))
    return 'Private use only'
  return ''
}
export function selectable(bot) {
  return !unavailableReason(bot)
}
