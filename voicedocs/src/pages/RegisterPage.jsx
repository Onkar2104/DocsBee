import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle, Mail, Phone } from 'lucide-react'
import AuthLayout, { AuthHeading, AuthField, PasswordField, PasswordGuide, OtpField, AuthSubmit, AuthAlerts, AuthSuccess } from '../components/AuthLayout'
import { authErrorMessage, normalizeRegistrationContact } from '../lib/authValidation'
import { registerAccount, resendRegistrationOtp, verifyAccountEmail, verifyRegistrationEmail } from '../lib/logsbeeApi'

const initialForm={organizationName:'',organizationEmail:'',organizationContact:'+91 ',organizationAddress:'',firstName:'',lastName:'',adminEmail:'',adminContact:'+91 ',password:'',confirmPassword:''}
const stages=['Organization','Admin details','Verify organization','Verify admin']
const cooldownSeconds=60

export default function RegisterPage(){
  const [form,setForm]=useState(initialForm),[step,setStep]=useState(0)
  const [accountId,setAccountId]=useState(''),[adminUserId,setAdminUserId]=useState('')
  const [otp,setOtp]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState('')
  const [busy,setBusy]=useState(false),[resendUntil,setResendUntil]=useState(0),[clock,setClock]=useState(0)
  const lock=useRef(false)
  const remaining=Math.max(0,Math.ceil((resendUntil-clock)/1000))
  useEffect(()=>{
    if(!resendUntil)return
    const timer=setInterval(()=>setClock(Date.now()),1000)
    return()=>clearInterval(timer)
  },[resendUntil])
  function startCooldown(sent=true){
    const now=Date.now()
    setClock(now);setResendUntil(sent?now+cooldownSeconds*1000:0)
  }
  function updateField(event){const {name,value}=event.target;setForm(old=>({...old,[name]:value}))}
  function field(name){return {name,value:form[name],onChange:updateField,disabled:busy}}
  function nextOrganization(event){
    event.preventDefault();setError('')
    const contact=normalizeRegistrationContact(form.organizationContact)
    if(!contact){setError('Enter a valid organization contact number. Use a 10-digit Indian number or include an international country code.');return}
    if(form.organizationName.trim().length<2){setError('Enter an organization name.');return}
    setForm(old=>({...old,organizationContact:contact}));setStep(1)
  }
  async function run(action){
    if(lock.current)return
    lock.current=true;setBusy(true);setError('');setMessage('')
    try{await action()}catch(err){setError(authErrorMessage(err))}
    finally{lock.current=false;setBusy(false)}
  }
  function handleRegister(event){
    event.preventDefault()
    if(lock.current)return
    const organizationContact=normalizeRegistrationContact(form.organizationContact),adminContact=normalizeRegistrationContact(form.adminContact)
    if(!organizationContact){setStep(0);setError('Enter a valid organization contact number.');return}
    if(!adminContact){setError('Enter a valid administrator contact number. Use a 10-digit Indian number or include an international country code.');return}
    if(form.password!==form.confirmPassword){setError('Passwords do not match.');return}
    if(!form.firstName.trim()||!form.lastName.trim()){setError('Enter the administrator’s first and last names.');return}
    return run(async()=>{
      const result=await registerAccount({
        name:form.organizationName,email:form.organizationEmail,contact:organizationContact,address:form.organizationAddress||null,
        admin:{first_name:form.firstName,last_name:form.lastName,email:form.adminEmail,password:form.password,contact:adminContact},
      })
      setAccountId(result.account_id);setAdminUserId(result.admin_user_id)
      setForm(old=>({...old,organizationContact,adminContact,password:'',confirmPassword:''}))
      setMessage(result.message);setOtp('');setStep(2);startCooldown(result.verification_email_sent!==false)
    })
  }
  function handleVerify(event){
    event.preventDefault()
    if(otp.length!==6)return
    return run(async()=>{
      if(step===2){
        const result=await verifyAccountEmail(accountId,otp)
        setMessage(result.message);setStep(3);startCooldown(result.admin_verification_email_sent!==false)
      }else if(step===3){
        await verifyRegistrationEmail(adminUserId,otp)
        setStep(4);setResendUntil(0)
      }
      setOtp('')
    })
  }
  function handleResend(){
    if(remaining>0||step<2||step>3)return
    return run(async()=>{
      const result=await resendRegistrationOtp(accountId,step===2?'account':'admin')
      setMessage(result.message);setOtp('');startCooldown()
    })
  }
  const heading=[
    ['Create your organization','Set up your legal workspace in a few simple steps.'],
    ['Create your admin account','Set up the first administrator for your organization.'],
    ['Verify organization email',<>Enter the code sent to <strong>{form.organizationEmail}</strong>.</>],
    ['Verify admin email',<>Organization email verified. Enter the code sent to <strong>{form.adminEmail}</strong>.</>],
  ]
  return <AuthLayout>
    {step===4?<AuthSuccess title="Your organization is ready!"><p role="status">Your DocsBee workspace has been successfully created.</p><ul>{['Organization account created','Organization email verified','Administrator email verified','Account activated'].map(label=><li key={label}><CheckCircle size={17}/>{label}</li>)}</ul><Link className="da-primary" to="/login">Continue to sign in</Link></AuthSuccess>:<>
      <AuthHeading title={heading[step][0]} description={heading[step][1]} eyebrow={step>=2?'EMAIL VERIFICATION':'DOCSBEE WORKSPACE'}/>
      <nav className="da-steps" aria-label="Registration progress">{stages.map((label,i)=><div key={label} aria-current={i===step?'step':undefined} className={'da-step '+(i===step?'active':i<step?'done':'')}><strong>{i<step?'✓':i+1}</strong><i/><span>{label}</span></div>)}</nav>
      <AuthAlerts error={error} message={message}/>
      {step===0?<form className="da-form" onSubmit={nextOrganization}>
        <AuthField id="organizationName" label="Organization name *" {...field('organizationName')} required minLength={2} maxLength={150} autoComplete="organization" placeholder="Example Legal Associates"/>
        <AuthField id="organizationEmail" label="Organization email *" icon={Mail} {...field('organizationEmail')} type="email" required maxLength={255} autoComplete="section-organization email" placeholder="office@example.com"/>
        <AuthField id="organizationContact" label="Organization contact number *" icon={Phone} {...field('organizationContact')} type="tel" autoComplete="section-organization tel" required maxLength={40} placeholder="+91 98765 43210"/>
        <div className="da-field"><label htmlFor="organizationAddress">Organization address (optional)</label><div className="da-input"><textarea id="organizationAddress" {...field('organizationAddress')} rows={2} autoComplete="street-address" placeholder="City, State, Country"/></div></div>
        <p className="da-note">Use +91 for Indian numbers, or enter an international country code.</p>
        <AuthSubmit>Continue</AuthSubmit>
      </form>:step===1?<form className="da-form" onSubmit={handleRegister}>
        <div className="da-grid"><AuthField id="firstName" label="First name *" {...field('firstName')} required maxLength={100} autoComplete="given-name"/><AuthField id="lastName" label="Last name *" {...field('lastName')} required maxLength={100} autoComplete="family-name"/></div>
        <AuthField id="adminEmail" label="Admin email *" icon={Mail} {...field('adminEmail')} type="email" required maxLength={255} autoComplete="section-admin email" placeholder="admin@example.com"/>
        <AuthField id="adminContact" label="Admin contact number *" icon={Phone} {...field('adminContact')} type="tel" required maxLength={40} autoComplete="section-admin tel" placeholder="+91 98765 43210"/>
        <PasswordField id="password" label="Create password *" {...field('password')} autoComplete="new-password" minLength={8} maxLength={128} required/>
        <PasswordField id="confirmPassword" label="Confirm password *" {...field('confirmPassword')} autoComplete="new-password" minLength={8} maxLength={128} required/>
        <PasswordGuide password={form.password} confirm={form.confirmPassword}/>
        <p className="da-note">Both email addresses must be verified to activate the organization. Contact numbers do not require SMS verification.</p>
        <AuthSubmit busy={busy}>{busy?'Creating account…':'Create organization account'}</AuthSubmit>
        <button type="button" className="da-link" disabled={busy} onClick={()=>{setStep(0);setError('')}}><ArrowLeft size={16}/> Back to organization details</button>
      </form>:<form className="da-form" onSubmit={handleVerify}>
        <OtpField key={step} id="registrationOtp" value={otp} onChange={setOtp} disabled={busy}/>
        <AuthSubmit busy={busy} disabled={otp.length!==6}>{busy?'Please wait…':step===2?'Verify organization email':'Verify and activate account'}</AuthSubmit>
        <div className="da-spread"><span className="da-description">Didn’t receive the code?</span><button type="button" className="da-link" disabled={busy||remaining>0} onClick={handleResend}>{remaining>0?'Resend in '+remaining+'s':'Resend code'}</button></div>
        <p className="da-note">Both email verification steps are required before DocsBee access is enabled.</p>
      </form>}
      <p className="da-foot">Already have an account? <Link to="/login">Sign in</Link></p>
    </>}
  </AuthLayout>
}
