import { managedSessionsEnabled,attachManagedInterceptors,setManagedAccess,clearManagedAccess } from './sessionTransport'
import axios from 'axios'
import { env } from '../config/env'

export const logsbeeApi = axios.create({
  baseURL: env.logsbeeApiBaseUrl,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

// The Logsbee User service owns authentication and the canonical user profile.
let logsbeeAccessToken = !managedSessionsEnabled && typeof window !== 'undefined' ? window.localStorage.getItem('voicedocs_access_token') : null

export function setLogsbeeAccessToken(token) {
  if(managedSessionsEnabled){setManagedAccess(token);return}
  logsbeeAccessToken = token || null
  if (typeof window !== 'undefined') {
    if (logsbeeAccessToken) window.localStorage.setItem('voicedocs_access_token', logsbeeAccessToken)
    else window.localStorage.removeItem('voicedocs_access_token')
  }
}

export function clearLogsbeeAccessToken() {
  if(managedSessionsEnabled)clearManagedAccess()
  logsbeeAccessToken = null
  if (typeof window !== 'undefined') window.localStorage.removeItem('voicedocs_access_token')
}

if(managedSessionsEnabled)attachManagedInterceptors(logsbeeApi)
else logsbeeApi.interceptors.request.use((config) => {
  if (logsbeeAccessToken&&!config.skipAuth) {
    config.headers.Authorization = `Bearer ${logsbeeAccessToken}`
  }
  return config
})

export async function loginWithPassword({ email, password }) {
  const response = await logsbeeApi.post('/auth/login/password', {
    email,
    password,
  },{skipAuth:true})
  return response.data
}

export async function verifyLoginOtp({ challengeId, otp }) {
  const response = await logsbeeApi.post('/auth/login/verify-otp', {
    challenge_id: challengeId,
    otp,
  },{skipAuth:true})
  return response.data
}

export async function refreshLogsbeeToken(refreshToken) {
  const response = await logsbeeApi.post('/auth/login/refresh', {
    refresh_token: refreshToken,
  },{skipAuth:true})
  return response.data
}

export async function registerAccount(payload) {
  const response = await logsbeeApi.post('/accounts/register', payload,{skipAuth:true})
  return response.data
}

export async function checkOrganizationNameAvailability(name, { signal, authenticated = false } = {}) {
  const response = await logsbeeApi.get('/accounts/organization-name-availability', {
    params: { name }, signal, skipAuth: !authenticated,
  })
  return response.data
}

export async function fetchRegistrationStatus(accountId, adminUserId) {
  const response = await logsbeeApi.get('/accounts/register/status', {
    params: { account_id: accountId, admin_user_id: adminUserId }, skipAuth: true,
  })
  return response.data
}

export async function renameOrganization(name) {
  const response = await logsbeeApi.patch('/accounts/me/name', { name })
  return response.data
}

export async function resendRegistrationOtp(accountId, verificationType) {
  const response = await logsbeeApi.post('/accounts/register/resend-otp', {
    account_id: accountId,
    verification_type: verificationType,
  },{skipAuth:true})
  return response.data
}

export async function verifyRegistrationEmail(userId, otp) {
  const response = await logsbeeApi.post(`/users/${userId}/verification/email`, { otp },{skipAuth:true})
  return response.data
}
