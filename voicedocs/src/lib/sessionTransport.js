import axios from 'axios'

export const managedSessionsEnabled=import.meta.env.VITE_SECURITY_BROWSER_SESSIONS_ENABLED==='true'
const browserApi=axios.create({baseURL:'/identity-api/auth/session',withCredentials:true,timeout:20000,headers:{Accept:'application/json','Content-Type':'application/json'}})
let access=null
let refreshFlight=null
let epoch=0

export function setManagedAccess(token){access=token||null}
export function clearManagedAccess(){access=null;epoch++}
export function getManagedAccess(){return access}

function locked(action){
  // Web Locks serialize refresh across tabs on the same origin.
  return navigator.locks?.request?navigator.locks.request('docsbee-browser-session',action):action()
}

export function invalidSession(){
  clearManagedAccess()
  window.dispatchEvent(new Event('docsbee:session-invalid'))
}

export function tokenClaims(token){
  try{const part=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(atob(part))}catch{return null}
}
export function sameSession(previous,next){
  const before=tokenClaims(previous),after=tokenClaims(next)
  return Boolean(before?.sub&&before.sid&&after?.sub===before.sub&&after.sid===before.sid)
}
function expiresSoon(token){const payload=tokenClaims(token);return !payload?.exp||payload.exp*1000-Date.now()<60000}

export async function managedLogin(credentials){
  const response=await locked(()=>browserApi.post('/password',credentials))
  return response.data
}
export async function managedVerify({challengeId,otp}){
  const response=await locked(()=>browserApi.post('/verify-otp',{challenge_id:challengeId,otp}))
  return response.data
}
export function refreshManaged(){
  if(refreshFlight)return refreshFlight
  const started=epoch
  const previous=access
  refreshFlight=locked(async()=>{
    const response=await browserApi.post('/refresh',{})
    if(started!==epoch)throw new Error('Session changed during refresh')
    if(!response.data?.access_token)throw new Error('Missing access token')
    if(previous&&!sameSession(previous,response.data.access_token)){
      invalidSession()
      throw new Error('Browser session changed in another tab. Sign in again.')
    }
    setManagedAccess(response.data.access_token)
    return response.data
  }).catch(error=>{
    if(started===epoch&&[401,403].includes(error.response?.status))invalidSession()
    throw error
  }).finally(()=>{refreshFlight=null})
  return refreshFlight
}
export async function managedLogout(){
  const sid=tokenClaims(access)?.sid
  try{await locked(()=>browserApi.post('/logout',sid?{expected_session_id:sid}:{}))}
  catch(error){if(error.response?.status!==409)throw error}
  clearManagedAccess()
}
export function attachManagedInterceptors(client){
  client.interceptors.request.use(async config=>{
    if(config.skipAuth)return config
    if(access&&expiresSoon(access))await refreshManaged()
    if(access)config.headers.Authorization='Bearer '+access
    return config
  })
  client.interceptors.response.use(response=>response,async error=>{
    const config=error.config
    // Do not replay non-idempotent operations automatically.
    if(error.response?.status!==401||!config||config.skipAuth||config._docsbeeRetried||!access)throw error
    if(!['get','head'].includes((config.method||'get').toLowerCase())){
      // Revocation is enforced server-side. Do not blindly retry a mutation.
      await refreshManaged()
      throw error
    }
    config._docsbeeRetried=true
    const tokens=await refreshManaged()
    config.headers.Authorization='Bearer '+tokens.access_token
    return client.request(config)
  })
}
