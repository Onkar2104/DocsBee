import { getApiFieldErrors } from '../lib/errorMessages'
import { ValidatedForm } from '../components/forms/ValidatedForm'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle, Mail, Phone } from 'lucide-react'
import AuthLayout, { AuthHeading, AuthField, PasswordField, PasswordGuide, OtpField, AuthSubmit, AuthAlerts, AuthSuccess } from '../components/AuthLayout'
import { authErrorMessage, normalizeRegistrationContact } from '../lib/authValidation'
import { checkOrganizationNameAvailability, fetchRegistrationStatus, registerAccount, resendRegistrationOtp, verifyRegistrationEmail } from '../lib/logsbeeApi'
import { formatReservationRemaining, normalizeOrganizationDisplayName, reservationSecondsRemaining } from '../lib/organizationName'

const initialForm={organizationName:'',firstName:'',lastName:'',adminEmail:'',adminContact:'+91 ',password:'',confirmPassword:''}
const stages=['Organization','Admin details','Verify admin']
const cooldownSeconds=60
const PENDING_REGISTRATION_KEY='docsbee_pending_registration_v1'

function readPendingRegistration(){
  const params=new URLSearchParams(window.location.search)
  const accountId=params.get('resume'),adminUserId=params.get('admin')
  if(accountId&&adminUserId)return {accountId,adminUserId}
  try{return JSON.parse(window.localStorage.getItem(PENDING_REGISTRATION_KEY)||'null')}catch{return null}
}

export default function RegisterPage(){
  const [serverErrors,setServerErrors]=useState({})
  const [resume,setResume]=useState(readPendingRegistration)
  const [form,setForm]=useState(()=>({...initialForm,organizationName:resume?.organizationName||'',adminEmail:resume?.adminEmail||''}))
  const [step,setStep]=useState(resume?.accountId&&resume?.adminUserId?2:0)
  const [accountId,setAccountId]=useState(resume?.accountId||''),[adminUserId,setAdminUserId]=useState(resume?.adminUserId||'')
  const [reservation,setReservation]=useState({status:resume?'loading':'',expiresAt:resume?.expiresAt||null})
  const [clock,setClock]=useState(Date.now()),[otp,setOtp]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState('')
  const [busy,setBusy]=useState(false),[resendUntil,setResendUntil]=useState(0),[refreshingStatus,setRefreshingStatus]=useState(false)
  const [nameStatus,setNameStatus]=useState({status:'idle',message:'',name:''})
  const lock=useRef(false)
  const resumeAccountId=resume?.accountId
  const resumeAdminUserId=resume?.adminUserId
  const remaining=Math.max(0,Math.ceil((resendUntil-clock)/1000))
  const reservationSeconds=reservation.expiresAt?reservationSecondsRemaining(reservation.expiresAt,clock):null
  const reservationExpired=reservation.status==='expired'

  useEffect(()=>{
    if(!resumeAccountId||!resumeAdminUserId)return undefined
    let active=true
    const startIndicator=window.setTimeout(()=>{if(active)setRefreshingStatus(true)},0)
    fetchRegistrationStatus(resumeAccountId,resumeAdminUserId).then(status=>{
      if(!active)return
      const saved=(()=>{try{return JSON.parse(window.localStorage.getItem(PENDING_REGISTRATION_KEY)||'{}')}catch{return {}}})()
      const refreshed={accountId:resumeAccountId,adminUserId:resumeAdminUserId,organizationName:status.organization_name,adminEmail:status.administrator_email||saved.adminEmail||'',expiresAt:status.expires_at}
      setResume(refreshed);setForm(old=>({...old,organizationName:refreshed.organizationName||'',adminEmail:refreshed.adminEmail||''}))
      setReservation({status:status.status,expiresAt:status.expires_at})
      if(status.status==='expired')setStep(4)
      else if(status.status==='verified'){setStep(3);window.localStorage.removeItem(PENDING_REGISTRATION_KEY)}
      else setStep(2)
    }).catch(()=>{if(active)setReservation(old=>({...old,status:'unavailable'}))}).finally(()=>{if(active)setRefreshingStatus(false)})
    return()=>{active=false;window.clearTimeout(startIndicator)}
  },[resumeAccountId,resumeAdminUserId])

  useEffect(()=>{
    if(step!==0)return undefined
    const normalized=normalizeOrganizationDisplayName(form.organizationName)
    if(normalized.error){const timer=window.setTimeout(()=>setNameStatus({status:'invalid',message:normalized.error,name:normalized.name}),0);return()=>window.clearTimeout(timer)}
    const controller=new AbortController()
    const timer=window.setTimeout(()=>{
      setNameStatus({status:'checking',message:'Checking organization name…',name:normalized.name})
      checkOrganizationNameAvailability(normalized.name,{signal:controller.signal})
        .then(result=>{if(!controller.signal.aborted)setNameStatus(result.available?{status:'available',message:'Organization name is available.',name:normalized.name}:{status:'unavailable',message:'Organization name is already registered.',name:normalized.name})})
        .catch(requestError=>{if(!controller.signal.aborted&&requestError.code!=='ERR_CANCELED')setNameStatus({status:'error',message:'Unable to check availability. Please try again.',name:normalized.name})})
    },350)
    return()=>{window.clearTimeout(timer);controller.abort()}
  },[form.organizationName,step])

  useEffect(()=>{
    if(step!==2||reservation.status!=='pending')return undefined
    const timer=window.setInterval(()=>setClock(Date.now()),1000)
    return()=>window.clearInterval(timer)
  },[step,reservation.status])

  useEffect(()=>{
    if(step!==2||reservation.status!=='pending'||reservationSeconds!==0)return undefined
    let active=true
    const startIndicator=window.setTimeout(()=>{if(active)setRefreshingStatus(true)},0)
    fetchRegistrationStatus(accountId,adminUserId).then(status=>{
      if(!active)return
      setReservation({status:status.status,expiresAt:status.expires_at})
      if(status.status==='expired')setStep(4)
    }).catch(()=>{if(active)setError('Unable to confirm registration status. Please retry.')}).finally(()=>{if(active)setRefreshingStatus(false)})
    return()=>{active=false;window.clearTimeout(startIndicator)}
  },[step,reservation.status,reservationSeconds,accountId,adminUserId])

  function persistRegistration(value){
    setResume(value)
    window.localStorage.setItem(PENDING_REGISTRATION_KEY,JSON.stringify(value))
  }
  function updateField(event){const {name,value}=event.target;setForm(old=>({...old,[name]:value}))}
  function field(name){return {name,value:form[name],onChange:updateField,disabled:busy}}
  function nextOrganization(event){event.preventDefault();setError('');const normalized=normalizeOrganizationDisplayName(form.organizationName);if(normalized.error){setError(normalized.error);return}if(nameStatus.status!=='available'||nameStatus.name!==normalized.name){setError(nameStatus.status==='unavailable'&&nameStatus.name===normalized.name?'Organization name is already registered.':'Check organization name availability before continuing.');return}setForm(old=>({...old,organizationName:normalized.name}));setStep(1)}
  async function run(action){if(lock.current)return;lock.current=true;setBusy(true);setError('');setMessage('');try{await action()}catch(requestError){setServerErrors(getApiFieldErrors(requestError));if(requestError.response?.status===410){setReservation(old=>({...old,status:'expired'}));setStep(4);setError('');return}setError(authErrorMessage(requestError))}finally{lock.current=false;setBusy(false)}}
  function handleRegister(event){
    event.preventDefault();if(lock.current)return
    const normalizedName=normalizeOrganizationDisplayName(form.organizationName)
    if(normalizedName.error||nameStatus.status!=='available'||nameStatus.name!==normalizedName.name){setStep(0);setError(normalizedName.error||'Check organization name availability before registering.');return}
    const adminContact=normalizeRegistrationContact(form.adminContact)
    if(!adminContact){setError('Enter a valid administrator contact number. Use a 10-digit Indian number or include an international country code.');return}
    if(form.password!==form.confirmPassword){setError('Passwords do not match.');return}
    if(!form.firstName.trim()||!form.lastName.trim()){setError('Enter the administrator’s first and last names.');return}
    return run(async()=>{
      const result=await registerAccount({name:form.organizationName,admin:{first_name:form.firstName,last_name:form.lastName,email:form.adminEmail,password:form.password,contact:adminContact}})
      const pending={accountId:result.account_id,adminUserId:result.admin_user_id,organizationName:result.organization_name,adminEmail:result.admin_email,expiresAt:result.registration_expires_at}
      setAccountId(result.account_id);setAdminUserId(result.admin_user_id);persistRegistration(pending)
      setReservation({status:'pending',expiresAt:result.registration_expires_at})
      setForm(old=>({...old,adminContact,password:'',confirmPassword:''}))
      setMessage(result.message);setOtp('');setStep(2);setClock(Date.now());startCooldown(result.verification_email_sent!==false)
    })
  }
  function startCooldown(sent=true){const now=Date.now();setClock(now);setResendUntil(sent?now+cooldownSeconds*1000:0)}
  function handleVerify(event){event.preventDefault();if(otp.length!==6||reservationExpired||refreshingStatus)return;return run(async()=>{await verifyRegistrationEmail(adminUserId,otp);window.localStorage.removeItem(PENDING_REGISTRATION_KEY);setResume(null);setStep(3);setResendUntil(0);setOtp('')})}
  function handleResend(){if(remaining>0||step!==2||reservationExpired||refreshingStatus)return;return run(async()=>{const result=await resendRegistrationOtp(accountId,'admin');setMessage(result.message);setOtp('');startCooldown()})}
  function registerAgain(){window.localStorage.removeItem(PENDING_REGISTRATION_KEY);window.history.replaceState({},'',window.location.pathname);setResume(null);setReservation({status:'',expiresAt:null});setForm(initialForm);setAccountId('');setAdminUserId('');setOtp('');setError('');setMessage('');setStep(0)}
  const heading=[['Create your organization','Choose a name for your DocsBee workspace.'],['Create your admin account','Set up the first administrator for your organization.'],['Verify admin email',<>Enter the code sent to <strong>{form.adminEmail}</strong>.</>]]

  return <AuthLayout>
    {step===3?<AuthSuccess title="Your organization is ready!"><p role="status">Your DocsBee workspace has been successfully created.</p><ul>{['Organization account created','Administrator email verified','Account activated'].map(label=><li key={label}><CheckCircle size={17}/>{label}</li>)}</ul><Link className="da-primary" to="/login">Continue to sign in</Link></AuthSuccess>:step===4?<AuthSuccess title="Registration expired"><p role="alert">Your registration has expired because your email address was not verified within 24 hours. Please register again to create your organization.</p><button type="button" className="da-primary" onClick={registerAgain}>Register again</button></AuthSuccess>:<>
      <AuthHeading title={heading[step][0]} description={heading[step][1]} eyebrow={step===2?'EMAIL VERIFICATION':'DOCSBEE WORKSPACE'}/>
      {step<2&&<nav className="da-steps" aria-label="Registration progress">{stages.map((label,i)=><div key={label} aria-current={i===step?'step':undefined} className={'da-step '+(i===step?'active':i<step?'done':'')}><strong>{i<step?'✓':i+1}</strong><i/><span>{label}</span></div>)}</nav>}
      <AuthAlerts error={error} message={message}/>
      {step===0?<ValidatedForm serverErrors={serverErrors} className="da-form" onSubmit={nextOrganization}>
        <AuthField id="organizationName" label="Organization name *" {...field('organizationName')} required minLength={3} maxLength={150} autoComplete="organization" placeholder="Example Legal Associates"/>
        <p className={'da-note org-name-status org-name-'+nameStatus.status} role="status" aria-live="polite">{nameStatus.message||'Enter at least 3 characters.'}</p><AuthSubmit disabled={nameStatus.status!=='available'||nameStatus.name!==normalizeOrganizationDisplayName(form.organizationName).name}>Continue</AuthSubmit>
      </ValidatedForm>:step===1?<ValidatedForm serverErrors={serverErrors} className="da-form" onSubmit={handleRegister}>
        <div className="da-grid"><AuthField id="firstName" label="First name *" {...field('firstName')} required maxLength={100} autoComplete="given-name"/><AuthField id="lastName" label="Last name *" {...field('lastName')} required maxLength={100} autoComplete="family-name"/></div>
        <AuthField id="adminEmail" label="Admin email *" icon={Mail} {...field('adminEmail')} type="email" required maxLength={255} autoComplete="section-admin email" placeholder="admin@example.com"/>
        <AuthField id="adminContact" label="Admin contact number *" icon={Phone} {...field('adminContact')} type="tel" required maxLength={40} autoComplete="section-admin tel" placeholder="+91 98765 43210"/>
        <PasswordField id="password" label="Create password *" {...field('password')} autoComplete="new-password" minLength={8} maxLength={128} required/><PasswordField id="confirmPassword" data-confirm="password" label="Confirm password *" {...field('confirmPassword')} autoComplete="new-password" minLength={8} maxLength={128} required/>
        <PasswordGuide password={form.password} confirm={form.confirmPassword}/><p className="da-note">Verify the administrator email to activate the organization. The administrator contact number is retained for account security.</p>
        <AuthSubmit busy={busy}>{busy?'Creating account…':'Create organization account'}</AuthSubmit><button type="button" className="da-link" disabled={busy} onClick={()=>{setStep(0);setError('')}}><ArrowLeft size={16}/> Back to organization details</button>
      </ValidatedForm>:<ValidatedForm serverErrors={serverErrors} className="da-form" onSubmit={handleVerify}>
        <p className="da-note">Your organization name <strong>{form.organizationName}</strong> is reserved for 24 hours. Verify <strong>{form.adminEmail}</strong> before the reservation expires.</p>
        <p className="da-note" role="status" aria-live="polite">{refreshingStatus?'Checking registration status…':formatReservationRemaining(reservationSeconds)}{reservation.expiresAt&&<> · Expires {new Date(reservation.expiresAt).toLocaleString()}</>}</p>
        <OtpField key={step} id="registrationOtp" value={otp} onChange={setOtp} disabled={busy||reservationExpired||refreshingStatus||reservation.status!=='pending'}/><AuthSubmit busy={busy} disabled={otp.length!==6||reservationExpired||refreshingStatus||reservation.status!=='pending'}>Verify and activate account</AuthSubmit>
        <div className="da-spread"><span className="da-description">Didn’t receive the code?</span><button type="button" className="da-link" disabled={busy||remaining>0||reservationExpired||refreshingStatus||reservation.status!=='pending'} onClick={handleResend}>{remaining>0?'Resend in '+remaining+'s':'Resend code'}</button></div>
      </ValidatedForm>}
      {step!==2&&<p className="da-foot">Already have an account? <Link to="/login">Sign in</Link></p>}
    </>}
  </AuthLayout>
}
