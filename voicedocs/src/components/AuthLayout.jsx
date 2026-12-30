import { useControl } from './forms/useControl'
import PageBackButton from './PageBackButton'
import ThemeToggle from './ThemeToggle'
import { useState } from 'react'
import { ArrowRight, AudioLines, BriefcaseBusiness, Check, CheckCircle, Cloud, Eye, EyeOff, FileText, LoaderCircle, LockKeyhole, ShieldCheck } from 'lucide-react'
import './authRedesign.css'

function Brand(){return <div className="da-brand"><img src="/docsbee-logo.png" alt="" width="44" height="44"/><span>Docs<span>Bee</span></span></div>}

export default function AuthLayout({children}){
  return <main className="da-shell"><div className="db-auth-toggle"><ThemeToggle/></div>
    <aside className="da-side"><div><Brand/><div className="da-intro"><h2>Your legal practice.<br/><span>One workspace.</span></h2><p>From spoken words to organized legal documents, manage your practice with DocsBee.</p></div>
      <div className="da-features">{[[AudioLines,'Voice-powered document drafting'],[BriefcaseBusiness,'Clients, cases and legal templates'],[ShieldCheck,'Role-based workspace access']].map(([Icon,label])=><div key={label}><span className="da-symbol"><Icon size={19}/></span>{label}</div>)}</div></div>
      <div><div className="da-mock" aria-hidden="true"><div className="da-mock-head"><span className="da-symbol"><FileText size={20}/></span><div><strong>Legal document</strong><small>Document workspace</small></div></div><div className="da-paper"><strong>LEGAL DOCUMENT</strong>{[100,94,75,100,85,62].map((w,i)=><i key={i} style={{width:w+'%'}}/>)}</div><div className="da-mock-foot"><Cloud size={16}/> Google Drive backup support</div></div><small>DocsBee by Logsbee</small></div>
    </aside>
    <section className="da-main"><div className="da-formarea"><PageBackButton fallback="/login"/><div className="da-mobile-brand"><Brand/></div>{children}<footer className="da-secure"><LockKeyhole size={14}/> Authentication powered by Logsbee</footer></div></section>
  </main>
}

export function AuthHeading({title,description,eyebrow='DOCSBEE WORKSPACE'}){return <header className="da-heading"><p className="da-eyebrow">{eyebrow}</p><h1>{title}</h1><p className="da-description">{description}</p></header>}

export function AuthField({id,label,icon:Icon, ...props}){const {attributes,feedback}=useControl();return <div className="da-field"><label htmlFor={id}>{label}</label><div className="da-input">{Icon&&<Icon size={17}/>}<input {...attributes} id={id} {...props}/></div>{feedback}</div>}

export function PasswordField({id,label,...props}){const [visible,setVisible]=useState(false);const {attributes,feedback}=useControl();return <div className="da-field"><label htmlFor={id}>{label}</label><div className="da-input"><LockKeyhole size={17}/><input data-password="true" {...attributes} id={id} {...props} type={visible?'text':'password'}/><button type="button" className="da-eye" aria-label={visible?'Hide password':'Show password'} aria-pressed={visible} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>{feedback}</div>}

export function PasswordGuide({password,confirm}){const length=password.length>=8&&password.length<=128,mix=/[A-Z]/.test(password)&&/[a-z]/.test(password)&&/\d/.test(password)&&/[^a-zA-Z0-9]/.test(password),match=Boolean(password)&&password===confirm;const score=!password?0:!length?1:Math.min(4,2+(password.length>=12?1:0)+(mix?1:0));return <div className="da-guide"><div className="da-spread"><span>Password guidance</span><strong>{['Enter a password','Too short','Basic','Good','Stronger'][score]}</strong></div><div className={'da-meter score-'+score}>{[1,2,3,4].map(n=><i key={n} className={n<=score?'filled':''}/>)}</div>{[[length,'8–128 characters (required)'],[mix,'Mix letters, numbers and symbols (recommended)'],[match,'Passwords match']].map(([ok,label])=><div key={label} className={ok?'da-ok':''}>{ok?<Check size={13}/>:<span aria-hidden="true">○</span>}{label}</div>)}</div>}

export function OtpField({id,value,onChange,disabled,...props}){const {attributes,feedback}=useControl();return <div className="da-field"><label htmlFor={id}>6-digit verification code</label><div className="da-otp"><div className="da-otp-visual" aria-hidden="true">{Array.from({length:6},(_,i)=><span className={value[i]?'filled':i===value.length?'next':''} key={i}>{value[i]||''}</span>)}</div><input {...attributes} {...props} id={id} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required disabled={disabled} value={value} onChange={e=>onChange(e.target.value.replace(/\D/g,'').slice(0,6))}/></div>{feedback}</div>}

export function AuthSubmit({busy,disabled,children}){return <button className="da-primary" type="submit" disabled={busy||disabled}>{busy?<LoaderCircle className="da-spin" size={18}/>:null}{children}{!busy&&<ArrowRight size={17}/>}</button>}
export function AuthAlerts({error,message}){return <>{error&&<div className="da-alert da-error" role="alert">{error}</div>}{message&&<div className="da-alert" role="status">{message}</div>}</>}
export function AuthSuccess({title,children}){return <div className="da-success"><span className="da-success-icon"><CheckCircle size={34}/></span><h1>{title}</h1>{children}</div>}
