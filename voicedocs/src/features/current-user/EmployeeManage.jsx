import { getApiFieldErrors } from '../../lib/errorMessages'
import ValidatedControl from '../../components/forms/ValidatedControl'
import { ValidatedForm } from '../../components/forms/ValidatedForm'
import { useEffect, useState } from 'react'
import { logsbeeApi } from '../../lib/logsbeeApi'
import { api, getApiErrorMessage } from '../../lib/api'
import { SUPPORTED_LANGUAGES } from './languages'
import { X, Mail } from 'lucide-react'
import StorageConfirm from '../../components/StorageConfirm'
import '../../pages/storageRedesign.css'

function Roles({roles, value, change}) {
  return <ValidatedControl><select data-field="role_id" required value={value} onChange={e=>change(e.target.value)}><option value="">Select role</option>{roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></ValidatedControl>
}

export default function EmployeeManage({employee, user, close, refresh}) {
  const invite = !employee
  const id = employee?.id
  const path = '/employees/'+id
  const protectedRole = employee?.id===user.id || ['admin','super admin'].includes(employee?.role_name?.trim().toLowerCase())
  const [serverErrors,setServerErrors]=useState({})
  const [form,setForm]=useState({first_name:employee?.first_name||'',last_name:employee?.last_name||'',email:employee?.email||'',contact:employee?.contact||'',user_role_id:employee?.user_role_id||''})
  const [roles,setRoles]=useState(null),[prefs,setPrefs]=useState(null),[work,setWork]=useState(null)
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const [target,setTarget]=useState(''),[members,setMembers]=useState([]),[memberPage,setMemberPage]=useState(0),[more,setMore]=useState(false),[targetName,setTargetName]=useState(''),[confirmAction,setConfirmAction]=useState(null)
  const [invitation,setInvitation]=useState(null)
  const [resendUntil,setResendUntil]=useState(0),[clock,setClock]=useState(0)
  useEffect(()=>{if(!invitation)return;const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer)},[invitation])
  const remaining=Math.max(0,Math.ceil((resendUntil-clock)/1000))
  const [showDeletion,setShowDeletion]=useState(false)
  const [readiness,setReadiness]=useState(null)
  const [confirmation,setConfirmation]=useState('')
  useEffect(()=>{
    let active=true
    logsbeeApi.get('/roles/').then(({data})=>{if(active)setRoles(data.filter(r=>!r.is_deleted&&((!r.is_system_role&&r.account_id===user.account_id)||(r.is_system_role&&r.name.toLowerCase()==='user'))))}).catch(e=>{if(active)setError(getApiErrorMessage(e))})
    if(id){
      api.get(path+'/workload').then(({data})=>{if(active)setWork(data)}).catch(e=>{if(active)setError(getApiErrorMessage(e))})
      if(!employee.is_deleted)api.get(path+'/preferences').then(({data})=>{if(active)setPrefs(data)}).catch(e=>{if(active)setError(getApiErrorMessage(e))})
    }
    return()=>{active=false}
  },[id,path,user.account_id,employee?.is_deleted])
  async function run(action, message, finish=false){
    if(busy)return
    setBusy(true);setError('');setNotice('')
    try{await action();setNotice(message);if(finish){refresh();close()}}catch(e){setServerErrors(getApiFieldErrors(e));setError(getApiErrorMessage(e))}finally{setBusy(false)}
  }
  function save(e){
    e.preventDefault()
    if(invite)run(async()=>{const {data}=await logsbeeApi.post('/employees/invite',{first_name:form.first_name,last_name:form.last_name,email:form.email,role_id:form.user_role_id});setInvitation(data);const now=Date.now();setClock(now);setResendUntil(now+60000)},'Invitation created. Ask the user to verify their email.')
    else {const payload={first_name:form.first_name,last_name:form.last_name,contact:form.contact||null};if(!protectedRole)payload.user_role_id=form.user_role_id;run(()=>logsbeeApi.patch(path,payload),'Profile saved.',true)}
  }
  function status(action){setConfirmAction({title:action[0].toUpperCase()+action.slice(1)+' user?',message:'Confirm this account status change for '+employee.first_name+' '+employee.last_name+'.',label:action[0].toUpperCase()+action.slice(1),danger:action==='deactivate',execute:()=>run(()=>logsbeeApi.post(path+'/'+action),'User updated.',true)})}
  function loadMembers(page=1){run(async()=>{const {data}=await logsbeeApi.get('/employees/',{params:{status:'active',page,page_size:10}});setMembers(data.items.filter(m=>m.id!==id));setMore(data.pagination.has_next);setMemberPage(page)},'Select an eligible recipient.')}
  const field=(name,label,type='text')=><label className={['first_name','last_name'].includes(name)?undefined:'mg-wide'}>{label}<ValidatedControl><input name={name} type={type} required={name!=='contact'} value={form[name]} onChange={e=>setForm({...form,[name]:e.target.value})}/></ValidatedControl></label>
  return <div className="cm-modal mg-modal"><section role="dialog" aria-modal="true" aria-label={invite?'Invite user':'Manage user'}><header className="mg-modal-head"><h2>{invite?'Invite user':'Manage user'}</h2><button className="mg-close" type="button" disabled={busy} aria-label="Close" onClick={close}><X size={18}/></button></header>
    {invite?<p className="mg-muted">Invite a new member to your organization by email.</p>:<div className="mg-modal-hero"><span className="mg-avatar large">{[employee.first_name,employee.last_name].filter(Boolean).map(n=>n[0]).join('')||'U'}</span><div><h3>{employee.first_name} {employee.last_name}</h3><p className="mg-muted">{employee.email}</p><div className="mg-tools"><span className="mg-status role">{employee.role_name||'Unassigned'}</span><span className={'mg-status '+(employee.is_deleted?'deleted':employee.is_active?'active':'inactive')}>{employee.is_deleted?'Deleted':employee.is_active?'Active':'Inactive'}</span></div></div></div>}
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!employee?.is_deleted&&!invitation&&<ValidatedForm serverErrors={serverErrors} className="mg-section" onSubmit={save}>{!invite&&<h3>Personal information</h3>}<fieldset className="mg-form-grid" disabled={busy}>
      {field('first_name','First name')}{field('last_name','Last name')}{invite?field('email','Email','email'):field('contact','Contact number','tel')}
      {!protectedRole&&<label className="mg-wide">Role{roles?<Roles roles={roles} value={form.user_role_id} change={v=>setForm({...form,user_role_id:v})}/>:<span>Loading roles…</span>}</label>}
      </fieldset>{invite&&<div className="mg-note"><Mail size={16}/> The invited user must verify their email using the invitation OTP.</div>}<div className="mg-footer">{invite&&<button type="button" disabled={busy} onClick={close}>Cancel</button>}<button className="primary-button" disabled={!roles||busy}>{invite?'Send invitation':'Save profile'}</button></div></ValidatedForm>}
    {invitation&&<section className="mg-section"><h3>Invitation sent</h3><p className="mg-muted">The user must verify their email before joining the organization.</p><button type="button" disabled={busy||remaining>0} onClick={()=>run(async()=>{await logsbeeApi.post('/employees/invite/'+invitation.invitation_id+'/resend');const now=Date.now();setClock(now);setResendUntil(now+60000)},'OTP resent.')}>{remaining>0?'Resend in '+remaining+'s':'Resend OTP'}</button></section>}
    {!invite&&<><section className="mg-section"><h3>Workload</h3>{work?<div className="mg-workload">{[['Clients',work.assigned_clients],['Cases',work.assigned_cases],['Documents',work.documents]].map(([name,value])=><div key={name}><small>{name}</small><strong>{value}</strong></div>)}</div>:<p>Workload unavailable or loading.</p>}</section>
      {!employee.is_deleted&&prefs&&<ValidatedForm serverErrors={serverErrors} className="mg-section" onSubmit={e=>{e.preventDefault();run(()=>api.patch(path+'/preferences',prefs),'Preferences saved.')}}><fieldset disabled={busy}><legend>Preferences</legend><label>Default language<ValidatedControl><select value={prefs.default_language} onChange={e=>setPrefs({...prefs,default_language:e.target.value})}>{SUPPORTED_LANGUAGES.map(l=><option key={l.value} value={l.value}>{l.label}</option>)}</select></ValidatedControl></label><label className="mg-toggle-row"><span>Automatic backup</span><input className="mg-switch" role="switch" aria-label="Automatic backup" type="checkbox" checked={prefs.automatic_backup_enabled} onChange={e=>setPrefs({...prefs,automatic_backup_enabled:e.target.checked})}/></label><button className="primary-button">Save preferences</button></fieldset></ValidatedForm>}
      {!protectedRole&&<section className="mg-section"><h3>Account actions</h3><div className="mg-tools">{employee.is_deleted?<button disabled={busy} onClick={()=>status('restore')}>Restore user</button>:<><button disabled={busy} onClick={()=>status(employee.is_active?'deactivate':'activate')}>{employee.is_active?'Deactivate user':'Activate user'}</button><button disabled={busy} onClick={()=>{setShowDeletion(true);setConfirmation('');run(async()=>{const {data}=await api.get(path+'/deletion-readiness');setReadiness(data)},'Deletion requirements checked.')}} className="mg-danger">Review deletion</button>{employee.is_active&&<button disabled={busy} onClick={()=>run(()=>api.post(path+'/recover-assignments'),'Assignment permissions recovered.')}>Recover assignments</button>}</>}</div></section>}
      {showDeletion&& !protectedRole && !employee.is_deleted && <section className="mg-section" aria-label="Review user deletion">
        <h3>Delete user</h3>
        <p>Deletion preserves historical documents and authorship. Deactivate this user and transfer all client and case assignments first.</p>
        {readiness?<><p>Remaining clients: {readiness.workload.assigned_clients} · Remaining cases: {readiness.workload.assigned_cases}</p><p>{readiness.prerequisites_met?'Preliminary requirements met.':'Deletion requirements are not yet met.'}</p></>:<p>Deletion readiness unavailable or loading.</p>}
        <p role="status">Deletion is disabled until backend safety verification is complete.</p>
        <label>Type DELETE to confirm<input value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={busy}/></label>
        <button type="button" disabled={busy} onClick={()=>run(async()=>{const {data}=await api.get(path+'/deletion-readiness');setReadiness(data)},'Deletion requirements checked.')}>Refresh requirements</button>
        <button type="button" disabled>Delete user</button>
        <button type="button" disabled={busy} onClick={()=>{setShowDeletion(false);setConfirmation('')}}>Cancel</button>
      </section>}
      {work&&(work.assigned_clients>0||work.assigned_cases>0)&&<section className="mg-section"><h3>Reassign clients and cases</h3><p className="mg-note">Transfer assignments without changing document ownership.</p>
        {memberPage===0?<button disabled={busy} onClick={()=>loadMembers(1)}>Find recipients</button>:<><div className="mg-recipient-list" role="group" aria-label="Eligible recipients">{members.map(m=><label key={m.id}><input type="radio" name="recipient" disabled={busy} checked={target===m.id} onChange={()=>{setTarget(m.id);setTargetName(m.first_name+' '+m.last_name)}}/><span>{m.first_name} {m.last_name} — {m.role_name}</span></label>)}{!members.length&&<p>No eligible recipients on this page.</p>}</div><div className="mg-tools"><button type="button" disabled={busy||memberPage<=1} onClick={()=>loadMembers(memberPage-1)}>Previous</button><span>Page {memberPage}</span><button type="button" disabled={busy||!more} onClick={()=>loadMembers(memberPage+1)}>Next</button></div></>}
        {target&&<p className="mg-note">Selected recipient: {targetName}</p>}
        <button disabled={!target||busy} onClick={()=>setConfirmAction({title:'Transfer assignments?',message:'Transfer all client and case assignments to '+targetName+'? Document ownership will not change.',label:'Transfer assignments',execute:()=>run(async()=>{const {data}=await api.post(path+'/reassign',{target_user_id:target});setWork(data.remaining)},'Assignments transferred.')})}>Transfer assignments</button>
      </section>}
    </>}
    {(!invite||invitation)&&<div className="mg-footer"><button type="button" disabled={busy} onClick={close}>Close</button></div>}
    {confirmAction&&<StorageConfirm title={confirmAction.title} message={confirmAction.message} confirmLabel={confirmAction.label} danger={confirmAction.danger} onCancel={()=>setConfirmAction(null)} onConfirm={()=>{const execute=confirmAction.execute;setConfirmAction(null);void execute()}}/>}
  </section></div>
}
