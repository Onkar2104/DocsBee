import { useCallback,useEffect,useRef,useState } from 'react'
import { Link,useNavigate } from 'react-router-dom'
import { ShieldCheck,KeyRound,Monitor,History,Bell,LockKeyhole,LogOut,RefreshCw } from 'lucide-react'
import ClientsWorkspace from '../features/clients/ClientsWorkspace'
import { useAuth } from '../context/useAuth'
import { PasswordField,PasswordGuide,OtpField,AuthSubmit,AuthAlerts } from '../components/AuthLayout'
import StorageConfirm from '../components/StorageConfirm'
import WorkspaceSecurityActivity from '../components/WorkspaceSecurityActivity'
import { fetchOrganizationAiPolicy } from '../features/current-user/aiPolicyApi'
import { authErrorMessage } from '../lib/authValidation'
import { requestSecurityCode,changePassword,changeTwoFactor,fetchSessions,revokeSession,revokeOthers,revokeAll,fetchSecurityActivity,fetchSecurityPreferences,updateSecurityPreferences,securityEventLabel } from '../features/current-user/securityApi'
import './managementRedesign.css'
import './storageRedesign.css'
import './securityV1.css'

const baseTabs=[['overview','Overview',ShieldCheck],['password','Change password',KeyRound],['two-factor','Email 2FA',LockKeyhole],['sessions','Active sessions',Monitor],['activity','Login activity',History],['alerts','Security alerts',Bell]]
const date=value=>value?new Date(value).toLocaleString():'Unknown'

function Pagination({data,busy,change}){
  if(!data)return null
  return <div className="as-row as-pagination"><button type="button" className="secondary-button" disabled={busy||!data.has_previous} onClick={()=>change(data.page-1)}>Previous</button><span>Page {data.page} · {data.total_records} records</span><button type="button" className="secondary-button" disabled={busy||!data.has_next} onClick={()=>change(data.page+1)}>Next</button></div>
}

function SensitiveForm({kind,user,onComplete}){
  const two=kind==='two-factor',needsCode=two||user.is_two_factor_authenticated
  const [current,setCurrent]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[otp,setOtp]=useState('')
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[until,setUntil]=useState(0),[clock,setClock]=useState(0)
  const lock=useRef(false)
  const remaining=Math.max(0,Math.ceil((until-clock)/1000))
  useEffect(()=>{if(!until)return;const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer)},[until])
  async function run(action){if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await action()}catch(e){setError(authErrorMessage(e))}finally{lock.current=false;setBusy(false)}}
  function sendCode(){if(!current||remaining)return;return run(async()=>{const result=await requestSecurityCode(current,two?'two_factor_change':'password_change');const now=Date.now();setClock(now);setUntil(now+1000*result.resend_cooldown_seconds);setOtp('');setNotice('Verification code requested. Check your registered email.')})}
  function submit(e){e.preventDefault();if(!two&&password!==confirm){setError('Passwords do not match.');return}return run(async()=>{
    const result=two?await changeTwoFactor({current_password:current,enabled:!user.is_two_factor_authenticated,otp}):await changePassword({current_password:current,new_password:password,confirm_password:confirm,...(needsCode?{otp}:{})})
    setCurrent('');setPassword('');setConfirm('');setOtp('')
    if(!two||result.sign_in_required)await onComplete(result.message)
    else setNotice(result.message)
  })}
  return <article className="as-card"><h2>{two?(user.is_two_factor_authenticated?'Disable email 2FA':'Enable email 2FA'):'Update password'}</h2><p>{two?'Confirm your identity before changing additional sign-in verification.':'Choose a unique password. The previous five passwords cannot be reused.'}</p><AuthAlerts error={error} message={notice}/>
    <form className="da-form" onSubmit={submit}>
      <PasswordField id={'as-current-'+kind} label="Current password" value={current} onChange={e=>setCurrent(e.target.value)} autoComplete="current-password" required disabled={busy}/>
      {!two&&<><PasswordField id="as-new" label="New password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password" required minLength={8} maxLength={128} disabled={busy}/><PasswordField id="as-confirm" label="Confirm new password" value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password" required minLength={8} maxLength={128} disabled={busy}/><PasswordGuide password={password} confirm={confirm}/></>}
      {needsCode&&<><p className="as-note">An email code is required. Your registered email address is {user.email}.</p><button className="secondary-button" type="button" disabled={busy||!current||remaining>0||!user.is_email_verified} onClick={sendCode}>{remaining?'Resend in '+remaining+'s':until?'Resend code':'Send verification code'}</button><OtpField id={'as-otp-'+kind} value={otp} onChange={setOtp} disabled={busy}/></>}
      <p className="as-note">For your security, completing this change signs out all sessions. Save any open work first.</p>
      <AuthSubmit busy={busy} disabled={!current||(needsCode&&(!until||otp.length!==6))||(!two&&(password.length<8||password!==confirm))}>{two?(user.is_two_factor_authenticated?'Verify and disable':'Verify and enable'):'Change password'}</AuthSubmit>
    </form>
  </article>
}

export default function SecurityPage(){
  const {user}=useAuth()
  if(!user?.id)return null
  const identityKey = JSON.stringify([user.id, user.account_id, user.role?.name, user.role?.is_system_role])
  return <SecurityWorkspace key={identityKey} identityKey={identityKey}/>
}

function SecurityWorkspace({identityKey}){
  const {user,signOutRevoked}=useAuth()
  const navigate=useNavigate()
  const [adminCheck,setAdminCheck]=useState(null)
  useEffect(()=>{let active=true;fetchOrganizationAiPolicy().then(data=>{if(active)setAdminCheck({key:identityKey,allowed:data.can_manage===true})}).catch(()=>{if(active)setAdminCheck({key:identityKey,allowed:false})});return()=>{active=false}},[identityKey])
  const canManageWorkspace=adminCheck?.key===identityKey&&adminCheck.allowed
  const tabs=canManageWorkspace?[...baseTabs,['workspace','Workspace activity',History]]:baseTabs
  const [tab,setTab]=useState('overview'),[sessionPage,setSessionPage]=useState(1),[activityPage,setActivityPage]=useState(1),[filter,setFilter]=useState('all')
  const [sessions,setSessions]=useState(null),[activity,setActivity]=useState(null),[preferences,setPreferences]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[confirm,setConfirm]=useState(null),[revision,setRevision]=useState(0)
  const lock=useRef(false)
  const mounted=useRef(false)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
  useEffect(()=>{
    let active=true
    const promise=tab==='overview'?Promise.all([fetchSessions(1),fetchSecurityActivity(1)]):tab==='sessions'?fetchSessions(sessionPage):tab==='activity'?fetchSecurityActivity(activityPage,filter):tab==='alerts'?fetchSecurityPreferences():null
    if(!promise)return
    promise.then(data=>{if(!active)return;if(tab==='overview'){setSessions(data[0]);setActivity(data[1])}else if(tab==='sessions')setSessions(data);else if(tab==='activity')setActivity(data);else setPreferences(data)}).catch(e=>{if(active)setError(authErrorMessage(e))})
    return()=>{active=false}
  },[tab,sessionPage,activityPage,filter,revision])
  const selectTab=t=>{setError('');setNotice('');setTab(t);setConfirm(null)}
  const finish=useCallback(async message=>{if(!mounted.current)return;await signOutRevoked();if(!mounted.current)return;navigate('/login',{replace:true,state:{securityMessage:message||'Sign in again to continue.'}})},[signOutRevoked,navigate])
  async function action(fn){
    if(lock.current)return
    lock.current=true;setBusy(true);setError('');setNotice('')
    try{await fn()}catch(e){setError(authErrorMessage(e))}finally{lock.current=false;setBusy(false)}
  }
  function revoke(){
    const target=confirm;setConfirm(null)
    return action(async()=>{const result=target.kind==='all'?await revokeAll():target.kind==='others'?await revokeOthers():await revokeSession(target.id);if(result.sign_in_required){await finish(result.message);return}setNotice(result.message);setRevision(v=>v+1)})
  }
  return <ClientsWorkspace title="Profile & Settings" contentClassName="mg-workspace"><header className="mg-heading"><div><Link to="/profile">Profile &amp; Settings</Link><h1>Security &amp; Privacy</h1><p>Manage your sign-in protection and account access.</p></div></header>
    <nav className="mg-tabs as-tabs" aria-label="Security sections">{tabs.map(([id,label,Icon])=><button key={id} type="button" aria-pressed={tab===id} className={'profile-tab '+(tab===id?'active':'')} disabled={busy} onClick={()=>selectTab(id)}><Icon size={16}/>{label}</button>)}</nav>
    <AuthAlerts error={error} message={notice}/>
    {tab==='overview'&&<><article className="as-card as-row"><span className="mg-symbol"><ShieldCheck size={24}/></span><div className="as-grow"><h2>Account protection</h2><p>{user.is_email_verified?'Verified email':'Email not verified'} · Email 2FA {user.is_two_factor_authenticated?'enabled':'disabled'}</p></div></article><div className="as-grid"><article className="as-card"><p>Active managed sessions</p><h2>{sessions?.pagination?.total_records??'—'}</h2><button className="secondary-button" onClick={()=>selectTab('sessions')}>Manage sessions</button></article><article className="as-card"><p>Recent security events</p><h2>{activity?.pagination?.total_records??'—'}</h2><button className="secondary-button" onClick={()=>selectTab('activity')}>View activity</button></article></div><article className="as-card">{tabs.slice(1).map(([id,label,Icon])=><div className="as-item as-row" key={id}><span className="mg-symbol"><Icon size={19}/></span><strong className="as-grow">{label}</strong><button type="button" className="secondary-button" onClick={()=>selectTab(id)}>Manage</button></div>)}</article></>}
    {tab==='workspace'&&(canManageWorkspace?<WorkspaceSecurityActivity key={identityKey}/>:<article className="as-card"><p>Organization administrator access is required.</p></article>)}
    {tab==='password'&&<SensitiveForm key="password" kind="password" user={user} onComplete={finish}/>}
    {tab==='two-factor'&&<><article className="as-card"><h2>Email two-factor authentication</h2><p>{user.is_two_factor_authenticated?'Enabled':'Disabled'} · {user.email}</p><p>Email verification provides additional sign-in protection, but is not phishing-resistant.</p></article><SensitiveForm key="2fa" kind="two-factor" user={user} onComplete={finish}/></>}
    {tab==='sessions'&&<article className="as-card"><div className="as-row"><h2 className="as-grow">Active managed sessions</h2><button type="button" className="secondary-button" disabled={busy} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={15}/>Refresh</button></div><p>Device labels are approximate. Session management affects the shared Logsbee identity.</p>
      {!sessions?<p role="status">Loading sessions…</p>:<>{!sessions.managed_session&&<p className="as-note">You are using the legacy sign-in flow. Enable managed browser sessions to manage this device individually. Sign out everywhere also revokes legacy credentials.</p>}{sessions.items.map(row=><div className="as-item as-row" key={row.id}><span className="mg-symbol"><Monitor size={20}/></span><div className="as-grow"><strong>{row.device_label}</strong><small>Last refreshed: {date(row.last_active_at)}</small><small>Expires: {date(row.expires_at)}</small>{row.current&&<span className="setting-status enabled">Current session</span>}</div><button type="button" className="danger-outline-button" disabled={busy} onClick={()=>setConfirm({kind:'one',id:row.id})}>Sign out</button></div>)}{!sessions.items.length&&<p>No active managed sessions.</p>}<Pagination data={sessions.pagination} busy={busy} change={page=>{setSessionPage(page);setSessions(null)}}/><div className="as-actions"><button type="button" className="danger-outline-button" disabled={busy||!sessions.managed_session} onClick={()=>setConfirm({kind:'others'})}>Sign out other managed devices</button><button type="button" className="danger-outline-button" disabled={busy} onClick={()=>setConfirm({kind:'all'})}><LogOut size={15}/> Sign out everywhere</button></div></>}
    </article>}
    {tab==='activity'&&<article className="as-card"><div className="as-row"><h2 className="as-grow">Login activity</h2><select aria-label="Filter login activity" value={filter} onChange={e=>{setFilter(e.target.value);setActivityPage(1);setActivity(null)}}><option value="all">All activity</option><option value="success">Successful sign-ins</option><option value="failed">Failed sign-ins</option><option value="security">Security changes</option></select></div><p>Events from the last 90 days. Older activity is not available.</p>{!activity?<p role="status">Loading activity…</p>:<>{activity.items.map(row=><div className="as-item as-row" key={row.id}><span className="mg-symbol"><ShieldCheck size={18}/></span><div className="as-grow"><strong>{securityEventLabel(row.event_type)}</strong><small>{date(row.created_at)}{row.device_label?' · '+row.device_label:''}</small></div><span className={'as-outcome '+row.outcome}>{row.outcome==='failed'?'Failed':'Recorded'}</span></div>)}{!activity.items.length&&<p>No matching activity.</p>}<Pagination data={activity.pagination} busy={busy} change={page=>{setActivityPage(page);setActivity(null)}}/></>}</article>}
    {tab==='alerts'&&<article className="as-card"><h2>Security alerts</h2><p>Important security changes are recorded in your activity and queued for email delivery.</p>{['Password changed or reset','Email 2FA changed','All sessions revoked','Possible refresh-token reuse','Repeated unsuccessful sign-in attempts'].map(label=><div className="as-item as-row" key={label}><span className="as-grow">{label}</span><span className="setting-status enabled">Enabled</span></div>)}{preferences?<label className="as-row"><input type="checkbox" checked={preferences.new_login_alerts} disabled={busy} onChange={e=>{const checked=e.target.checked;void action(async()=>{setPreferences(await updateSecurityPreferences(checked));setNotice('Security preference saved.')})}}/> Email me about new managed sign-in sessions</label>:<p role="status">Loading preferences…</p>}<p className="as-note">Email delivery depends on the configured provider and scheduled security worker.</p></article>}
    {confirm&&<StorageConfirm title={confirm.kind==='all'?'Sign out everywhere?':confirm.kind==='others'?'Sign out other managed devices?':'Sign out this session?'} message="The selected sessions will be revoked. Affected devices must sign in again. Save open work before continuing." confirmLabel="Sign out" danger onCancel={()=>setConfirm(null)} onConfirm={revoke}/>}
  </ClientsWorkspace>
}
