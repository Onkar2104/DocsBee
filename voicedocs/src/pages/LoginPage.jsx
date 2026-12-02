import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { ArrowLeft, Mail } from 'lucide-react'
import AuthLayout, { AuthHeading, AuthField, PasswordField, OtpField, AuthSubmit, AuthAlerts } from '../components/AuthLayout'
import { logsbeeApi, verificationRequestOptions } from '../lib/logsbeeApi'
import { authErrorMessage } from '../lib/authValidation'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, verifyOtp, isLoading } = useAuth()
  const lock=useRef(false)
  const [busy,setBusy]=useState(false)
  const [step, setStep] = useState('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [otp, setOtp] = useState('')
  const [challengeId, setChallengeId] = useState('')
  const [message, setMessage] = useState(()=>location.state?.securityMessage||'')
  const [error, setError] = useState('')
  const [recoveryStage, setRecoveryStage] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [resendAt, setResendAt] = useState(0)

  const [clock, setClock] = useState(0)
  const remaining = Math.max(0, Math.ceil((resendAt-clock)/1000))
  useEffect(()=>{
    if(!resendAt)return
    const timer=setInterval(()=>setClock(Date.now()),1000)
    return ()=>clearInterval(timer)
  },[resendAt])

  async function handlePasswordSubmit(event) {
    event.preventDefault()
    if(lock.current||isLoading)return
    lock.current=true
    setBusy(true)
    setError('')
    setMessage('')

    try {
      const result = await login({ email, password })
      if (result.requires2FA) {
        setChallengeId(result.challengeId)
        setMessage(result.message || 'A verification code has been sent to your registered email.')
        setPassword('')
        setStep('otp')
      } else {
        navigate('/', { replace: true })
      }
    } catch (requestError) {
      setError(authErrorMessage(requestError))
    } finally {lock.current=false;setBusy(false)}
  }

  async function handleOtpSubmit(event) {
    event.preventDefault()
    if(lock.current||isLoading)return
    lock.current=true
    setBusy(true)
    setError('')

    try {
      await verifyOtp({ challengeId, otp })
      navigate('/', { replace: true })
    } catch (requestError) {
      setError(authErrorMessage(requestError))
    } finally {lock.current=false;setBusy(false)}
  }

  async function recover(event, verify=false) {
    event.preventDefault()
    if(lock.current||isLoading)return
    if(!verify && Date.now()<resendAt) {
      setError('Please wait before requesting another code.')
      return
    }
    lock.current=true
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const {data} = await logsbeeApi.post('/users/verification/recover', {
        email, password, ...(verify ? {otp} : {})
      }, verificationRequestOptions)
      setMessage(data.message)
      setOtp('')
      if(data.next_step==='sign_in') {
        setPassword('')
        setStep('password')
        setCodeSent(false)
        setResendAt(0)
        setRecoveryStage('')
      } else {
        setRecoveryStage(data.next_step)
        setCodeSent(!verify)
        setClock(Date.now())
        setResendAt(verify ? 0 : Date.now()+1000*(data.resend_cooldown_seconds||60))
      }
    } catch(requestError) {
      if(!verify && (requestError.code==='ECONNABORTED'||requestError.code==='ETIMEDOUT'||requestError.code==='ERR_NETWORK')) {
        setMessage('The request could not be confirmed. If you received a code, enter it below. Otherwise wait before requesting another code.')
        setCodeSent(true)
        setClock(Date.now());setResendAt(Date.now()+60000)
      } else {
        setError(authErrorMessage(requestError))
      }
    } finally {lock.current=false;setBusy(false)}
  }

  const disabled=busy||isLoading
  return <AuthLayout>
    <AuthHeading title={step==='password'?'Welcome back':step==='recovery'?'Resume email verification':'Verify your identity'} description={step==='password'?'Sign in to your DocsBee workspace.':step==='recovery'?'Confirm your registered credentials to finish email verification.':<>Enter the verification code sent to your registered email: <strong>{email}</strong>.</>} eyebrow={step==='password'?'DOCSBEE WORKSPACE':'EMAIL VERIFICATION'}/>
    <AuthAlerts error={error} message={message}/>
    {step==='password'?<><form className="da-form" onSubmit={handlePasswordSubmit}>
      <AuthField id="email" label="Email address" icon={Mail} type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@organization.com" required disabled={disabled}/>
      <PasswordField id="password" label="Password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password" required disabled={disabled}/>
      <div className="da-spread"><span/><Link to="/forgot-password">Forgot password?</Link></div>
      <AuthSubmit busy={disabled}>{disabled?'Signing in…':'Sign in'}</AuthSubmit>
    </form><button className="da-link" type="button" disabled={disabled} onClick={()=>{setStep('recovery');setError('');setMessage('');setOtp('');setCodeSent(false);setResendAt(0);setRecoveryStage('')}}>Resume email verification</button><p className="da-foot">New to DocsBee? <Link to="/register">Create an account</Link></p><p className="da-foot">Invited by your organization? <Link to="/accept-invitation">Accept invitation</Link></p></>:step==='recovery'?<form className="da-form" onSubmit={e=>recover(e,codeSent)}>
      <AuthField id="recovery-email" label="Registered email" icon={Mail} type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required disabled={disabled||codeSent}/>
      <PasswordField id="recovery-password" label="Password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required disabled={disabled||codeSent}/>
      {codeSent&&<><p>{recoveryStage==='account_email_verification'?'Enter the organization email code.':recoveryStage==='email_verification'?'Enter your personal email code.':'Enter the verification code you received.'}</p><OtpField id="recovery-otp" value={otp} onChange={setOtp} disabled={disabled}/></>}
      <AuthSubmit busy={disabled} disabled={codeSent&&otp.length!==6}>{disabled?(codeSent?'Please wait…':'Sending verification code…'):codeSent?'Verify email':'Send verification code'}</AuthSubmit>
      {codeSent&&<button className="da-link" type="button" disabled={disabled||remaining>0} onClick={e=>recover(e)}>{remaining>0?`Resend in ${remaining}s`:'Resend code'}</button>}
      {!codeSent&&<button className="da-link" type="button" disabled={disabled||!email||!password} onClick={()=>{setCodeSent(true);setError('');setMessage('Enter the latest verification code you received.')}}>Already received a code?</button>}
      <button className="da-link" type="button" disabled={disabled} onClick={()=>{setStep('password');setPassword('');setOtp('');setCodeSent(false);setResendAt(0);setRecoveryStage('');setMessage('');setError('')}}><ArrowLeft size={16}/> Back to sign in</button>
    </form>:<form className="da-form" onSubmit={handleOtpSubmit}>
      <OtpField id="otp" value={otp} onChange={setOtp} disabled={disabled}/>
      <AuthSubmit busy={disabled} disabled={otp.length!==6}>{disabled?'Verifying…':'Verify and sign in'}</AuthSubmit>
      <button className="da-link" type="button" disabled={disabled} onClick={()=>{setStep('password');setOtp('');setChallengeId('');setMessage('');setError('')}}><ArrowLeft size={16}/> Back to sign in</button>
    </form>}
  </AuthLayout>
}
