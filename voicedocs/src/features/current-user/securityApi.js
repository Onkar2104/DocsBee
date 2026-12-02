import { logsbeeApi } from '../../lib/logsbeeApi'

export const sendResetOtp=email=>logsbeeApi.post('/auth/forgot-password/send-otp',{email},{skipAuth:true}).then(r=>r.data)
export const resetPassword=data=>logsbeeApi.post('/auth/forgot-password/reset',data,{skipAuth:true}).then(r=>r.data)
export const requestSecurityCode=(current_password,purpose)=>logsbeeApi.post('/users/me/security/reauthenticate',{current_password,purpose}).then(r=>r.data)
export const changePassword=data=>logsbeeApi.post('/users/change-password',data).then(r=>r.data)
export const changeTwoFactor=data=>logsbeeApi.post('/users/me/security/two-factor',data).then(r=>r.data)
export const fetchSessions=page=>logsbeeApi.get('/users/me/sessions',{params:{page}}).then(r=>r.data)
export const revokeSession=id=>logsbeeApi.delete('/users/me/sessions/'+encodeURIComponent(id)).then(r=>r.data)
export const revokeOthers=()=>logsbeeApi.post('/users/me/sessions/revoke-others',{}).then(r=>r.data)
export const revokeAll=()=>logsbeeApi.post('/users/me/sessions/revoke-all',{}).then(r=>r.data)
export const fetchSecurityActivity=(page=1,filter='all')=>logsbeeApi.get('/users/me/security/activity',{params:{page,filter}}).then(r=>r.data)
export const fetchSecurityPreferences=()=>logsbeeApi.get('/users/me/security/preferences').then(r=>r.data)
export const updateSecurityPreferences=new_login_alerts=>logsbeeApi.patch('/users/me/security/preferences',{new_login_alerts}).then(r=>r.data)
export const securityEventLabel=kind=>({login_success:'Successful sign-in',login_failed:'Unsuccessful sign-in',logout:'Signed out',password_changed:'Password changed',password_reset:'Password reset',two_factor_enabled:'Email 2FA enabled',two_factor_disabled:'Email 2FA disabled',session_revoked:'Session revoked',other_sessions_revoked:'Other managed sessions revoked',all_sessions_revoked:'All sessions revoked',refresh_reuse:'Possible refresh credential reuse',repeated_login_failures:'Repeated unsuccessful sign-in attempts'})[kind]||'Security event'

export const requestEmailVerification=()=>logsbeeApi.post('/users/me/verification/email',{}).then(r=>r.data)
export const verifyPersonalEmail=otp=>logsbeeApi.post('/users/me/verification/email',{otp}).then(r=>r.data)
