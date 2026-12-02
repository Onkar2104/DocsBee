import { useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { env } from '../config/env'
import { getApiErrorMessage } from '../lib/api'

export default function AcceptInvitationPage() {
  const [email,setEmail]=useState('')
  const [otp,setOtp]=useState('')
  const [password,setPassword]=useState('')
  const [confirm,setConfirm]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [done,setDone]=useState(false)
  async function submit(event) {
    event.preventDefault()
    if(busy)return
    setError('')
    if(password!==confirm){setError('Passwords do not match.');return}
    setBusy(true)
    try {
      await axios.post(env.logsbeeApiBaseUrl.replace(/\/$/,'')+'/employees/invite/verify',{email:email.trim().toLowerCase(),otp,password},{timeout:15000})
      setPassword('');setConfirm('');setOtp('');setDone(true)
    } catch(e){setError(getApiErrorMessage(e))}
    finally{setBusy(false)}
  }
  return <main className="auth-shell"><section className="auth-card">
    <div className="brand-mark docsbee-brand"><img src="/docsbee-logo.png" alt="DocsBee" width="46" height="46"/></div>
    <p className="eyebrow">DOCSBEE WORKSPACE</p>
    <h1>{done?'Welcome to your organization':'Accept employee invitation'}</h1>
    {done?<><p role="status">Your employee account has been created. Sign in with your new password.</p><Link to="/login">Continue to sign in</Link></>:<>
      <p className="auth-description">Enter the email and verification code from your organization invitation, then create your password.</p>
      {error&&<div className="alert alert-error" role="alert">{error}</div>}
      <form className="auth-form" onSubmit={submit}>
        <label htmlFor="invite-email">Invited email address</label><input id="invite-email" type="email" autoComplete="username" required maxLength={255} disabled={busy} value={email} onChange={e=>setEmail(e.target.value)}/>
        <label htmlFor="invite-otp">6-digit verification code</label><input id="invite-otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required disabled={busy} value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,'').slice(0,6))}/>
        <label htmlFor="invite-password">Create password</label><input id="invite-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required disabled={busy} value={password} onChange={e=>setPassword(e.target.value)}/>
        <label htmlFor="invite-confirm">Confirm password</label><input id="invite-confirm" type="password" autoComplete="new-password" minLength={8} maxLength={128} required disabled={busy} value={confirm} onChange={e=>setConfirm(e.target.value)}/>
        <button className="primary-button" disabled={busy||otp.length!==6}>{busy?'Verifying invitation…':'Verify and join organization'}</button>
      </form>
      <p className="auth-footnote">Code expired or not received? Ask your organization administrator to resend it.</p>
      <Link to="/login">Back to sign in</Link>
    </>}
  </section></main>
}
