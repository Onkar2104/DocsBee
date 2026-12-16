import { createReadCache } from './readCache'
import { createReadCoalescer } from './inFlightReads'
import { managedSessionsEnabled,attachManagedInterceptors,setManagedAccess,clearManagedAccess,getManagedAccess } from './sessionTransport'
import axios from 'axios'
import { env } from '../config/env'

export const api = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

// Persist the access token so a browser refresh does not discard the session.
const ACCESS_TOKEN_STORAGE_KEY = 'voicedocs_access_token'
let accessToken = !managedSessionsEnabled && typeof window !== 'undefined' ? window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) : null

export function setAccessToken(token) {
  invalidateReadCache()
  if(managedSessionsEnabled){setManagedAccess(token);return}
  accessToken = token || null
  if (typeof window !== 'undefined') {
    if (accessToken) window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken)
    else window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY)
  }
}

export function clearAccessToken() {
  invalidateReadCache()
  if(managedSessionsEnabled)clearManagedAccess()
  accessToken = null
  if (typeof window !== 'undefined') window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY)
}

if(managedSessionsEnabled)attachManagedInterceptors(api)
else api.interceptors.request.use((config) => {
  if (accessToken&&!config.skipAuth) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

export function getApiErrorMessage(error) {
  if (error.response?.data?.detail) {
    const detail = error.response.data.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      const messages = detail.map(issue => {
        if (issue?.loc?.includes('phone_number') && issue.type === 'value_error' &&
            typeof issue.msg === 'string' && /valid phone number/i.test(issue.msg)) {
          return 'Please enter a valid phone number.'
        }
        if (typeof issue?.msg !== 'string') return ''
        const message = issue.msg.replace(/^Value error,\s*/i, '').trim()
        const field = Array.isArray(issue.loc) ? issue.loc.filter(part => typeof part === 'string' && !['body', 'query', 'path', 'header'].includes(part)).at(-1) : null
        const label = field ? field.replace(/_/g, ' ').replace(/^./, char => char.toUpperCase()) : ''
        return message ? (label ? label + ': ' + message : message) : ''
      }).filter(Boolean)
      return [...new Set(messages)].join(' ') || 'Please check the entered details and try again.'
    }
    if (typeof detail.message === 'string') return detail.message
    return 'Unable to complete the request. Please check the entered details and try again.'
  }

  if (error.code === 'ECONNABORTED') {
    return 'The API request timed out. Please try again.'
  }

  if (!axios.isAxiosError(error)) {
    return error instanceof Error && error.message ? error.message : 'An unexpected error occurred.'
  }

  if (!error.response) {
    return 'Unable to reach the DocsBee API. Check the backend URL and server status.'
  }

  return error.message || 'An unexpected API error occurred.'
}

// Memory-only identity key; never log or persist it.
export function getReadSessionKey(){return managedSessionsEnabled?getManagedAccess():accessToken}

// Invalidate pending-read sharing across writes, including failed writes.
let readGeneration=0
const sharedRead=createReadCoalescer()
const readCache=createReadCache()
let cacheSession=null
function invalidateReadCache(){readGeneration++;readCache.clear()}

const isWrite=config=>!['get','head','options'].includes((config?.method||'get').toLowerCase())
api.interceptors.request.use(config=>{if(isWrite(config))invalidateReadCache();return config})
api.interceptors.response.use(response=>{if(isWrite(response.config))invalidateReadCache();return response},error=>{if(error.config&&isWrite(error.config))invalidateReadCache();return Promise.reject(error)})
// Opt in only for ordinary JSON reads, not downloads or side-effecting GETs.
export function readJson(path,params,{ttl=0,signal}={}){
 const session=getReadSessionKey()
 if(cacheSession!==session){invalidateReadCache();cacheSession=session}
 const generation=readGeneration
 const load=()=>api.get(path,{params,signal}).then(response=>response.data)
 if(!session||signal)return load()
 const key=JSON.stringify([generation,path,params,ttl])
 if(ttl>0){
  const cached=readCache.get(key)
  if(cached!==undefined)return Promise.resolve(cached)
 }
 return sharedRead(JSON.stringify([session,key]),async()=>{
  if(getReadSessionKey()!==session)throw new Error('Session changed before request')
  const value=await load()
  if(ttl>0&&getReadSessionKey()===session&&readGeneration===generation)readCache.set(key,value,ttl)
  return value
 })
}
