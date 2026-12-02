import { useRef, useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { ArrowLeft, Mail } from 'lucide-react'
import AuthLayout, { AuthHeading, AuthField, PasswordField, OtpField, AuthSubmit, AuthAlerts } from '../components/AuthLayout'
import { verifyBeforeLogin } from '../lib/logsbeeApi'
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
  const [verificationSent, setVerificationSent] = useState(false)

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
      if (requestError.response?.status === 403 && requestError.response?.data?.detail === 'Please verify your email before signing in') {
        setStep('email-verification')
        setVerificationSent(false)
        setOtp('')
        setMessage('Verify your email before signing in. Request a code to continue.')
      } else setError(authErrorMessage(requestError))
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

  async function handleEmailVerification(event, send = false) {
    event.preventDefault()
    if (lock.current || isLoading) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const result = await verifyBeforeLogin({ email, password, ...(send ? {} : { otp }) })
      if (result.is_email_verified) {
        setPassword('')
        setOtp('')
        setStep('password')
        setVerificationSent(false)
        setMessage('Email verified. Enter your password to sign in.')
      } else {
        setVerificationSent(true)
        setMessage('Verification code sent. Check your inbox.')
      }
    } catch (requestError) {
      setError(authErrorMessage(requestError))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  const disabled=busy||isLoading
  return <AuthLayout>
    <AuthHeading title={step==='password'?'Welcome back':'Verify your identity'} description={step==='password'?'Sign in to your DocsBee workspace.':<>Enter the verification code sent to your registered email: <strong>{email}</strong>.</>} eyebrow={step==='password'?'DOCSBEE WORKSPACE':'EMAIL VERIFICATION'}/>
    <AuthAlerts error={error} message={message}/>
    {step==='password'?<><form className="da-form" onSubmit={handlePasswordSubmit}>
      <AuthField id="email" label="Email address" icon={Mail} type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@organization.com" required disabled={disabled}/>
      <PasswordField id="password" label="Password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password" required disabled={disabled}/>
      <div className="da-spread"><span/><Link to="/forgot-password">Forgot password?</Link></div>
      <AuthSubmit busy={disabled}>{disabled?'Signing in…':'Sign in'}</AuthSubmit>
    </form><p className="da-foot">New to DocsBee? <Link to="/register">Create an account</Link></p><p className="da-foot">Invited by your organization? <Link to="/accept-invitation">Accept invitation</Link></p></>:step==='email-verification'?<form className="da-form" onSubmit={event=>handleEmailVerification(event,!verificationSent)}>
      {verificationSent&&<OtpField id="email-verification-otp" value={otp} onChange={setOtp} disabled={disabled}/>}
      <AuthSubmit busy={disabled} disabled={verificationSent&&otp.length!==6}>{verificationSent?'Verify email':'Send verification code'}</AuthSubmit>
      {verificationSent&&<button className="da-link" type="button" disabled={disabled} onClick={event=>handleEmailVerification(event,true)}>Resend code</button>}
      <button className="da-link" type="button" disabled={disabled} onClick={()=>{setStep('password');setPassword('');setOtp('');setMessage('');setError('')}}><ArrowLeft size={16}/> Back to sign in</button>
    </form>:<form className="da-form" onSubmit={handleOtpSubmit}>
      <OtpField id="otp" value={otp} onChange={setOtp} disabled={disabled}/>
      <AuthSubmit busy={disabled} disabled={otp.length!==6}>{disabled?'Verifying…':'Verify and sign in'}</AuthSubmit>
      <button className="da-link" type="button" disabled={disabled} onClick={()=>{setStep('password');setOtp('');setChallengeId('');setMessage('');setError('')}}><ArrowLeft size={16}/> Back to sign in</button>
    </form>}
  </AuthLayout>
}
