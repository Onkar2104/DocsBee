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
  if(managedSessionsEnabled){setManagedAccess(token);return}
  accessToken = token || null
  if (typeof window !== 'undefined') {
    if (accessToken) window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken)
    else window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY)
  }
}

export function clearAccessToken() {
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
    return typeof detail === 'string' ? detail : JSON.stringify(detail)
  }

  if (error.code === 'ECONNABORTED') {
    return 'The API request timed out. Please try again.'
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
const isWrite=config=>!['get','head','options'].includes((config?.method||'get').toLowerCase())
api.interceptors.request.use(config=>{if(isWrite(config))readGeneration++;return config})
api.interceptors.response.use(response=>{if(isWrite(response.config))readGeneration++;return response},error=>{if(error.config&&isWrite(error.config))readGeneration++;return Promise.reject(error)})
// Opt in only for ordinary JSON reads, not downloads or side-effecting GETs.
export function readJson(path,params){
 const session=getReadSessionKey()
 const load=()=>api.get(path,{params}).then(response=>response.data)
 return session?sharedRead(JSON.stringify([session,readGeneration,path,params]),()=>{
  if(getReadSessionKey()!==session)throw new Error('Session changed before request')
  return load()
 }):load()
}
