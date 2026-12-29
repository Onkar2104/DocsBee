import { getApiFieldErrors } from '../lib/errorMessages'
import { ValidatedForm } from '../components/forms/ValidatedForm'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { env } from '../config/env'
import { Mail } from 'lucide-react'
import AuthLayout, { AuthHeading, AuthField, PasswordField, PasswordGuide, OtpField, AuthSubmit, AuthAlerts, AuthSuccess } from '../components/AuthLayout'
import { authErrorMessage } from '../lib/authValidation'

export default function AcceptInvitationPage() {
  const lock=useRef(false)
  const [serverErrors,setServerErrors]=useState({})
  const [email,setEmail]=useState('')
  const [otp,setOtp]=useState('')
  const [password,setPassword]=useState('')
  const [confirm,setConfirm]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [done,setDone]=useState(false)
  async function submit(event) {
    event.preventDefault()
    if(lock.current)return
    setError('')
    if(password!==confirm){setError('Passwords do not match.');return}
    lock.current=true;setBusy(true)
    try {
      await axios.post(env.logsbeeApiBaseUrl.replace(/\/$/,'')+'/employees/invite/verify',{email:email.trim().toLowerCase(),otp,password},{timeout:15000})
      setPassword('');setConfirm('');setOtp('');setDone(true)
    } catch(e){setServerErrors(getApiFieldErrors(e));setError(authErrorMessage(e))}
    finally{lock.current=false;setBusy(false)}
  }
  return <AuthLayout>
    {done?<AuthSuccess title="Welcome to your organization!"><p role="status">Your user account has been created. Sign in with your new password.</p><Link className="da-primary" to="/login">Continue to sign in</Link></AuthSuccess>:<>
      <AuthHeading title="Join your organization" description="Accept your invitation and create your DocsBee password."/>
      <AuthAlerts error={error}/>
      <ValidatedForm serverErrors={serverErrors} className="da-form" onSubmit={submit}>
        <AuthField id="invite-email" label="Invited email address" icon={Mail} type="email" autoComplete="username" required maxLength={255} disabled={busy} value={email} onChange={e=>setEmail(e.target.value)}/>
        <OtpField id="invite-otp" value={otp} onChange={setOtp} disabled={busy}/>
        <PasswordField id="invite-password" label="Create password" autoComplete="new-password" minLength={8} maxLength={128} required disabled={busy} value={password} onChange={e=>setPassword(e.target.value)}/>
        <PasswordField id="invite-confirm" data-confirm="invite-password" label="Confirm password" autoComplete="new-password" minLength={8} maxLength={128} required disabled={busy} value={confirm} onChange={e=>setConfirm(e.target.value)}/>
        <PasswordGuide password={password} confirm={confirm}/>
        <AuthSubmit busy={busy} disabled={otp.length!==6}>{busy?'Verifying invitation…':'Verify and join organization'}</AuthSubmit>
      </ValidatedForm>
      <p className="da-foot">Code expired or not received? Ask your organization administrator to resend it.</p>
      <p className="da-foot"><Link to="/login">Back to sign in</Link></p>
    </>}
  </AuthLayout>
}
