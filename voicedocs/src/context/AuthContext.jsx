import { managedSessionsEnabled,managedLogin,managedVerify,refreshManaged,managedLogout } from '../lib/sessionTransport'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './authContext'
import { clearAccessToken, setAccessToken } from '../lib/api'
import { clearLogsbeeAccessToken, loginWithPassword, refreshLogsbeeToken, setLogsbeeAccessToken, verifyLoginOtp } from '../lib/logsbeeApi'
import { fetchCurrentUser } from '../features/current-user/currentUserApi'

const REFRESH_TOKEN_KEY = 'voicedocs_refresh_token'

function saveRefreshToken(token) {
  if (!managedSessionsEnabled&&token) window.localStorage.setItem(REFRESH_TOKEN_KEY, token)
}

function clearStoredTokens() {
  clearAccessToken()
  clearLogsbeeAccessToken()
  window.localStorage.removeItem(REFRESH_TOKEN_KEY)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  const completeAuthentication = useCallback(async (tokens) => {
    if (!tokens?.access_token) throw new Error('The authentication service did not return an access token.')
    setAccessToken(tokens.access_token)
    setLogsbeeAccessToken(tokens.access_token)
    if (tokens.refresh_token) saveRefreshToken(tokens.refresh_token)
    const currentUser = await fetchCurrentUser()
    setUser(currentUser)
    setIsAuthenticated(true)
    return currentUser
  }, [])

  useEffect(() => {
    let cancelled = false
    async function restoreSession() {
      try {
        if(managedSessionsEnabled){
          window.localStorage.removeItem(REFRESH_TOKEN_KEY)
          window.localStorage.removeItem('voicedocs_access_token')
          const tokens=await refreshManaged()
          if(!cancelled)await completeAuthentication(tokens)
          return
        }
        const savedRefreshToken = window.localStorage.getItem(REFRESH_TOKEN_KEY)
        if (savedRefreshToken) {
          try {
            const tokens = await refreshLogsbeeToken(savedRefreshToken)
            if (!cancelled) await completeAuthentication(tokens)
            return
          } catch (refreshError) {
            // A refresh token may be absent/expired; try the persisted access token once.
            const savedAccessToken = window.localStorage.getItem('voicedocs_access_token')
            if (!savedAccessToken) throw refreshError
            setAccessToken(savedAccessToken)
            setLogsbeeAccessToken(savedAccessToken)
            const currentUser = await fetchCurrentUser()
            if (!cancelled) { setUser(currentUser); setIsAuthenticated(true) }
            return
          }
        }
        const savedAccessToken = window.localStorage.getItem('voicedocs_access_token')
        if (savedAccessToken) {
          setAccessToken(savedAccessToken)
          setLogsbeeAccessToken(savedAccessToken)
          const currentUser = await fetchCurrentUser()
          if (!cancelled) { setUser(currentUser); setIsAuthenticated(true) }
        }
      } catch {
        if (!cancelled) { clearStoredTokens(); setUser(null); setIsAuthenticated(false) }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void restoreSession()
    return () => { cancelled = true }
  }, [completeAuthentication])

  const login = useCallback(async (credentials) => {
    setIsLoading(true)
    try {
      const result = await (managedSessionsEnabled?managedLogin(credentials):loginWithPassword(credentials))
      if (result.requires_2fa) return { requires2FA: true, challengeId: result.challenge_id, message: result.message }
      await completeAuthentication(result)
      return { requires2FA: false }
    } finally { setIsLoading(false) }
  }, [completeAuthentication])

  const verifyOtp = useCallback(async ({ challengeId, otp }) => {
    setIsLoading(true)
    try { await completeAuthentication(await (managedSessionsEnabled?managedVerify({challengeId,otp}):verifyLoginOtp({ challengeId, otp }))) }
    finally { setIsLoading(false) }
  }, [completeAuthentication])

  const finishSignOut=useCallback(()=>{clearStoredTokens();setUser(null);setIsAuthenticated(false)},[])
  useEffect(()=>{window.addEventListener('docsbee:session-invalid',finishSignOut);return()=>window.removeEventListener('docsbee:session-invalid',finishSignOut)},[finishSignOut])
  const logout = useCallback(async () => {
    if(managedSessionsEnabled){
      try{await managedLogout()}catch{
        window.dispatchEvent(new CustomEvent('voicedocs:notification',{detail:{title:'Sign-out failed',message:'Could not reach the authentication service. Please retry.',type:'error'}}))
        return false
      }
    }
    finishSignOut()
    return true
  },[finishSignOut])
  const signOutRevoked=useCallback(async()=>{
    if(managedSessionsEnabled){try{await managedLogout()}catch{/* The completed server revocation already invalidates the cookie. */}}
    finishSignOut()
  },[finishSignOut])

  const refreshUser=useCallback(async()=>{
    const fresh=await fetchCurrentUser()
    setUser(current=>current?.id===fresh.id?fresh:current)
    return fresh
  },[])

  const value = useMemo(() => ({ user, isAuthenticated, isLoading, login, verifyOtp, logout, signOutRevoked, refreshUser }), [user, isAuthenticated, isLoading, login, verifyOtp, logout, signOutRevoked, refreshUser])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}