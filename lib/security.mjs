import {createHash, createHmac, randomBytes, createCipheriv, createDecipheriv, timingSafeEqual} from 'node:crypto'

const digest = value => createHash('sha256').update(value).digest()
export const equal = (a,b) => timingSafeEqual(digest(a), digest(b))
function key(context) {
  return createHmac('sha256', process.env.SESSION_SECRET).update(context).digest()
}
export function seal(data,context='telegram') {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(context), iv)
  const body = Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()])
  return Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64')
}
export function unseal(value,context='telegram') {
  const raw = Buffer.from(value,'base64')
  const cipher = createDecipheriv('aes-256-gcm', key(context),raw.subarray(0,12))
  cipher.setAuthTag(raw.subarray(12,28))
  return JSON.parse(Buffer.concat([cipher.update(raw.subarray(28)),cipher.final()]).toString('utf8'))
}
function sign(id) {
  return createHmac('sha256',key('admin')).update(process.env.ADMIN_PASSWORD).update('.'+id).digest('hex')
}
export function issue() {
  const id = (Date.now()+8*3600000)+'-'+randomBytes(18).toString('hex')
  return id+'.'+sign(id)
}
export function valid(cookie='') {
  const [id,mac] = cookie.split('.')
  return !!mac && Number(id.split('-')[0])>Date.now() && equal(mac,sign(id))
}
