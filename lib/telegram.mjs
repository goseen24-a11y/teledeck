import { TelegramClient, Api, sessions, password, WebSocketTransport } from 'teleproto'
import { Problem, credentials } from './core.mjs'

import {parseUsername,resolveBot,addToDirectory,readFolder,mergeDirectory} from './directory.mjs'

const messages = {
  USERNAME_INVALID: 'Telegram rejected this username. Check the spelling.',
  USERNAME_NOT_OCCUPIED: 'No Telegram account was found for this username.',
  USERNAME_PURCHASE_AVAILABLE: 'This username is not assigned to a bot.',
  API_ID_INVALID: 'Check your API ID and hash.',
  PHONE_NUMBER_INVALID: 'Check your phone number and country code.',
  PHONE_NUMBER_BANNED: 'Telegram blocked this phone number.',
  PHONE_CODE_INVALID: 'Incorrect code. Try again.',
  PHONE_CODE_EXPIRED: 'The code expired. Cancel and start again.',
  PASSWORD_HASH_INVALID: 'Incorrect two-step verification password.',
  AUTH_KEY_UNREGISTERED: 'Telegram session expired. Disconnect and reconnect.',
  SESSION_REVOKED: 'Telegram session revoked. Disconnect and reconnect.',
  PHONE_NUMBER_UNOCCUPIED: 'Sign up in the official Telegram app first.',
  SESSION_EXPIRED: 'Session expired. Disconnect Telegram and reconnect.',
  PHONE_CODE_EMPTY: 'Enter the code Telegram sent you.',
  PHONE_NUMBER_FLOOD: 'Too many login attempts. Try again later.'
}
export async function telegram(action, body, state, Client = TelegramClient, relay = null) {
  if (action==='cancel' && state.step!=='connected') return {step:'setup'}
  if (action==='send' && state.step==='setup') state=credentials(body)
  else if (action==='code' && state.step==='code') {
    if (typeof body.code!=='string' || !/^\d{4,10}$/.test(body.code||'')) throw new Problem('Enter the code from Telegram.')
  } else if (action==='password' && state.step==='password') {
    if (!body.password || typeof body.password!=='string') throw new Problem('Enter your Telegram password.')
  } else if (state.step!=='connected' || !(['sync','disconnect','addBot'].includes(action) || (action==='relay' && relay))) {
    throw new Problem('Your session changed. Reload the page.',409)
  }

  const username=action==='addBot' ? parseUsername(body.username) : null
  const {apiId,apiHash,phone,session,phoneCodeHash} = state
  const options = {
    timeout:8, connectionRetries:2, requestRetries:4, autoReconnect:false, floodSleepThreshold:0,
    deviceModel:'Teledeck', appVersion:'1.0', systemVersion:'Node.js'
  }
  let client
  let viaWeb = !!state.viaWeb
  // Retry only opening the transport. Never replay a sign-in request after a timeout.
  for(let attempt=0;attempt<2;attempt++){
    client = new Client(new sessions.StringSession(session||''),apiId,apiHash,{
      ...options,...(viaWeb ? {transport:new WebSocketTransport()} : {})
    })
    client.setLogLevel('none')
    let timer
    try {
      await Promise.race([client.connect(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error('Timeout')),18000)
      })])
      break
    } catch(error) {
      await client.destroy().catch(()=>{})
      if(error.errorMessage || attempt===1) {
        if(action==='disconnect' && ['SESSION_REVOKED','AUTH_KEY_UNREGISTERED','SESSION_EXPIRED'].includes(error.errorMessage)) return {step:'setup'}
        throw new Problem(messages[error.errorMessage] || 'The server could not reach Telegram. Retry in a few minutes.',502)
      }
      viaWeb=!viaWeb
    } finally {
      clearTimeout(timer)
    }
  }
  const save = () => ({apiId,apiHash,session:client.session.save(),viaWeb})
  try {
    if (action==='relay') {
      await relay(client)
      return {...state,...save()}
    }
    if (action==='send') {
      const sent = await client.sendCode({apiId,apiHash}, phone)
      if(sent.emailRequired) throw new Problem('Set up a login email in the official Telegram app before continuing.')
      return {...save(),step:'code',emailCode:!!sent.emailCodeSent,phone,phoneCodeHash:sent.phoneCodeHash,expires:Date.now()+600000}
    }
    if (action==='code') {
      try {
        const auth=await client.invoke(new Api.auth.SignIn({phoneNumber:phone,phoneCodeHash,
          ...(state.emailCode ? {emailVerification:new Api.EmailVerificationCode({code:body.code})} : {phoneCode:body.code})}))
        if(auth instanceof Api.auth.AuthorizationSignUpRequired) throw new Problem('Use an existing Telegram account.')
      } catch (error) {
        if (error.errorMessage==='SESSION_PASSWORD_NEEDED')
          return {...save(),step:'password',expires:Date.now()+600000}
        throw error
      }
    }
    if (action==='password') {
      const info = await client.invoke(new Api.account.GetPassword())
      const check = await password.computeCheck(info,body.password)
      await client.invoke(new Api.auth.CheckPassword({password:check}))
    }
    if (action==='disconnect') {
      await client.invoke(new Api.auth.LogOut())
      return {step:'setup'}
    }
    if (action==='addBot') {
      const bot=await resolveBot(client,username)
      return {...state,...save(),bots:addToDirectory(state.bots,bot)}
    }
    if (action==='sync') {
      const found=new Map()
      for(const folderId of [0,1]) await readFolder(client,folderId,found)
      return {...state,...save(),...mergeDirectory(state,found)}
    }
    const me = await client.getMe()
    if(!me?.id || me.bot) throw new Problem('Telegram did not confirm your personal account.')
    return {...save(),step:'connected',account:me.firstName || me.username || 'Telegram',bots:[],synced:null}
  } catch (error) {
    if (error instanceof Problem) throw error
    if (action==='disconnect' && ['SESSION_REVOKED','AUTH_KEY_UNREGISTERED','SESSION_EXPIRED'].includes(error.errorMessage))
      return {step:'setup'}
    if (error.seconds) throw new Problem('Telegram asks you to wait '+error.seconds+' seconds.',429)
    throw new Problem(messages[error.errorMessage] || 'Could not complete the Telegram request. Try again later.',502)
  } finally {
    await client.destroy().catch(()=>{})
  }
}
