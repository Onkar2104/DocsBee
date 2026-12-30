import { ValidatedForm } from './forms/ValidatedForm'
import { useEffect,useId,useRef,useState } from 'react'
import { Mail, X, LoaderCircle } from 'lucide-react'
import { OtpField,AuthAlerts } from './AuthLayout'
import { authErrorMessage } from '../lib/authValidation'
import { requestEmailVerification,verifyPersonalEmail } from '../features/current-user/securityApi'
import './verifyEmailDialog.css'

export default function VerifyEmailDialog({email,onClose,onVerified}){
  const id=useId(),ref=useRef(null),lock=useRef(false)
  const [otp,setOtp]=useState(''),[sent,setSent]=useState(false),[verified,setVerified]=useState(false),[busy,setBusy]=useState(false)
  const [error,setError]=useState(''),[message,setMessage]=useState(''),[until,setUntil]=useState(0),[clock,setClock]=useState(0)
  const remaining=Math.max(0,Math.ceil((until-clock)/1000))
  useEffect(()=>{const dialog=ref.current;dialog.showModal();return()=>{if(dialog.open)dialog.close()}},[])
  useEffect(()=>{if(!until)return;const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer)},[until])
  async function run(action){
    if(lock.current)return
    lock.current=true;setBusy(true);setError('');setMessage('')
    try{await action()}catch(e){
      const retry=Number(e.response?.headers?.['retry-after'])
      if(e.response?.status===429&&Number.isFinite(retry)&&retry>0){const now=Date.now();setClock(now);setUntil(now+retry*1000)}
      setError(authErrorMessage(e))
    }finally{lock.current=false;setBusy(false)}
  }
  function send(){
    if(remaining>0)return
    return run(async()=>{
      const result=await requestEmailVerification()
      if(result.is_email_verified){setVerified(true);await onVerified();return}
      const now=Date.now()
      setClock(now);setUntil(now+Number(result.resend_cooldown_seconds)*1000)
      setSent(true);setOtp('');setMessage('Verification code sent. Check your inbox and spam folder.')
    })
  }
  function submit(event){
    event.preventDefault()
    if(verified)return run(onVerified)
    if(otp.length!==6)return
    return run(async()=>{
      const result=await verifyPersonalEmail(otp)
      if(!result.is_email_verified)throw new Error('Email verification was not confirmed.')
      setVerified(true);setOtp('');await onVerified()
    })
  }
  return <dialog ref={ref} className="db-email-dialog" aria-labelledby={id+'-title'} onCancel={event=>{event.preventDefault();if(!lock.current)onClose()}}>
    <header><span className="mg-symbol"><Mail size={21}/></span><h2 id={id+'-title'}>Verify email</h2><button type="button" aria-label="Close" className="fs-icon" disabled={busy} onClick={onClose}><X size={18}/></button></header>
    <p>Verify your registered email to enable password recovery and email two-factor authentication.</p>
    <strong className="db-email-address">{email}</strong>
    <AuthAlerts error={error} message={message}/>
    {verified?<button className="primary-button" type="button" disabled={busy} onClick={()=>run(onVerified)}>Refresh verification status</button>:<>
      <button className={sent?'secondary-button':'primary-button'} type="button" disabled={busy||remaining>0} onClick={send}>{busy&&<LoaderCircle size={16} className="da-spin"/>}{remaining?'Resend in '+remaining+'s':sent?'Resend code':'Send verification code'}</button>
      {sent&&<ValidatedForm className="da-form" onSubmit={submit}><OtpField id={id+'-otp'} value={otp} onChange={setOtp} disabled={busy}/><button className="primary-button" type="submit" disabled={busy||otp.length!==6}>Verify email</button></ValidatedForm>}
    </>}
  </dialog>
}
