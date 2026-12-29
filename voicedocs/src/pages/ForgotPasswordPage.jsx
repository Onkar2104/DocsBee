import { getApiFieldErrors } from '../lib/errorMessages'
import { ValidatedForm } from '../components/forms/ValidatedForm'
import { useEffect,useRef,useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail } from 'lucide-react'
import AuthLayout,{AuthHeading,AuthField,PasswordField,PasswordGuide,OtpField,AuthSubmit,AuthAlerts,AuthSuccess} from '../components/AuthLayout'
import { sendResetOtp,resetPassword } from '../features/current-user/securityApi'
import { authErrorMessage } from '../lib/authValidation'

export default function ForgotPasswordPage(){
  const [serverErrors,setServerErrors]=useState({})
  const [step,setStep]=useState(0),[email,setEmail]=useState(''),[otp,setOtp]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState('')
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[until,setUntil]=useState(0),[clock,setClock]=useState(0)
  const lock=useRef(false)
  const remaining=Math.max(0,Math.ceil((until-clock)/1000))
  useEffect(()=>{if(!until)return;const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer)},[until])
  async function run(action){if(lock.current)return;lock.current=true;setBusy(true);setError('');setMessage('');try{await action()}catch(e){setServerErrors(getApiFieldErrors(e));setError(authErrorMessage(e))}finally{lock.current=false;setBusy(false)}}
  function send(e){e?.preventDefault();if(remaining>0)return;return run(async()=>{const result=await sendResetOtp(email);const now=Date.now();setClock(now);setUntil(now+1000*result.resend_cooldown_seconds);setOtp('');setStep(1);setMessage('If the account is eligible and email delivery succeeds, you will receive a verification code. Check your inbox and spam folder.')})}
  function reset(e){e.preventDefault();if(password!==confirm){setError('Passwords do not match.');return}return run(async()=>{await resetPassword({email,otp,new_password:password,confirm_password:confirm});setPassword('');setConfirm('');setOtp('');setStep(2);setUntil(0)})}
  return <AuthLayout>{step===2?<AuthSuccess title="Password reset successfully"><p>All existing sessions have been revoked. Sign in again with your new password.</p><Link to="/login" className="da-primary">Back to sign in</Link></AuthSuccess>:<>
    <AuthHeading title={step===0?'Forgot your password?':'Choose a new password'} description={step===0?'Enter your registered email to request a recovery code.':<>Enter the code sent to <strong>{email}</strong> if your account is eligible.</>} eyebrow="ACCOUNT RECOVERY"/>
    <div className="da-steps">{['Enter email','Reset password','Complete'].map((label,i)=><div key={label} className={'da-step '+(i===step?'active':i<step?'done':'')}><strong>{i+1}</strong><i/><span>{label}</span></div>)}</div>
    <AuthAlerts error={error} message={message}/>
    {step===0?<ValidatedForm serverErrors={serverErrors} className="da-form" onSubmit={send}><AuthField id="recovery-email" icon={Mail} label="Registered email" type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required disabled={busy}/><AuthSubmit busy={busy}>Send verification code</AuthSubmit></ValidatedForm>:<ValidatedForm serverErrors={serverErrors} className="da-form" onSubmit={reset}>
      <OtpField id="recovery-code" value={otp} onChange={setOtp} disabled={busy}/><PasswordField id="recovery-password" label="New password" minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required disabled={busy}/><PasswordField id="recovery-confirm" data-confirm="recovery-password" label="Confirm new password" minLength={8} maxLength={128} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required disabled={busy}/><PasswordGuide password={password} confirm={confirm}/><AuthSubmit busy={busy} disabled={otp.length!==6||password!==confirm}>Reset password</AuthSubmit><div className="da-spread"><span className="da-description">Didn’t receive the code?</span><button className="da-link" type="button" disabled={busy||remaining>0} onClick={()=>send()}>{remaining?'Resend in '+remaining+'s':'Resend code'}</button></div><button type="button" className="da-link" disabled={busy} onClick={()=>{setStep(0);setOtp('');setPassword('');setConfirm('');setError('');setMessage('');setUntil(0)}}>Change email address</button></ValidatedForm>}
    <p className="da-foot"><Link to="/login">Back to sign in</Link></p></>}</AuthLayout>
}
