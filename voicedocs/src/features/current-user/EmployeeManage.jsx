import { useEffect, useState } from 'react'
import { logsbeeApi } from '../../lib/logsbeeApi'
import { api, getApiErrorMessage } from '../../lib/api'
import { SUPPORTED_LANGUAGES } from './languages'

function Roles({roles, value, change}) {
  return <select required value={value} onChange={e=>change(e.target.value)}><option value="">Select role</option>{roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select>
}

export default function EmployeeManage({employee, user, close, refresh}) {
  const invite = !employee
  const id = employee?.id
  const path = '/employees/'+id
  const protectedRole = employee?.id===user.id || ['admin','super admin'].includes(employee?.role_name?.trim().toLowerCase())
  const [form,setForm]=useState({first_name:employee?.first_name||'',last_name:employee?.last_name||'',email:employee?.email||'',contact:employee?.contact||'',user_role_id:employee?.user_role_id||''})
  const [roles,setRoles]=useState(null),[prefs,setPrefs]=useState(null),[work,setWork]=useState(null)
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const [target,setTarget]=useState(''),[members,setMembers]=useState([]),[memberPage,setMemberPage]=useState(1),[more,setMore]=useState(false)
  const [invitation,setInvitation]=useState(null)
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
    setBusy(true);setError('');setNotice('')
    try{await action();setNotice(message);if(finish){refresh();close()}}catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
  }
  function save(e){
    e.preventDefault()
    if(invite)run(async()=>{const {data}=await logsbeeApi.post('/employees/invite',{first_name:form.first_name,last_name:form.last_name,email:form.email,role_id:form.user_role_id});setInvitation(data)},'Invitation created. Ask the employee to verify their email.')
    else {const payload={first_name:form.first_name,last_name:form.last_name,contact:form.contact||null};if(!protectedRole)payload.user_role_id=form.user_role_id;run(()=>logsbeeApi.patch(path,payload),'Profile saved.',true)}
  }
  function status(action){if(window.confirm('Confirm '+action+' employee?'))run(()=>logsbeeApi.post(path+'/'+action),'Employee updated.',true)}
  function loadMembers(){run(async()=>{const {data}=await logsbeeApi.get('/employees/',{params:{status:'active',page:memberPage,page_size:10}});setMembers(old=>[...old,...data.items.filter(m=>m.id!==id)]);setMore(data.pagination.has_next);setMemberPage(p=>p+1)},'Select an eligible recipient.')}
  const field=(name,label,type='text')=><label>{label}<input type={type} required={name!=='contact'} value={form[name]} onChange={e=>setForm({...form,[name]:e.target.value})}/></label>
  return <div className="cm-modal"><section role="dialog" aria-modal="true" aria-label={invite?'Invite employee':'Manage employee'}><h2>{invite?'Invite employee':employee.first_name+' '+employee.last_name}</h2>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!employee?.is_deleted&&!invitation&&<form onSubmit={save}><fieldset disabled={busy}>
      {field('first_name','First name')}{field('last_name','Last name')}{invite?field('email','Email','email'):<><p>{employee.email}</p>{field('contact','Contact number','tel')}</>}
      {!protectedRole&&<label>Role{roles?<Roles roles={roles} value={form.user_role_id} change={v=>setForm({...form,user_role_id:v})}/>:<span>Loading roles…</span>}</label>}
      <button className="primary-button" disabled={!roles||busy}>{invite?'Send invitation':'Save profile'}</button>
    </fieldset></form>}
    {invitation&&<button disabled={busy} onClick={()=>run(()=>logsbeeApi.post('/employees/invite/'+invitation.invitation_id+'/resend'),'OTP resent.')}>Resend OTP (after 60 seconds)</button>}
    {!invite&&<><h3>Workload</h3>{work?<div className="employee-filters"><span>Clients: {work.assigned_clients}</span><span>Cases: {work.assigned_cases}</span><span>Documents: {work.documents}</span></div>:<p>Workload unavailable or loading.</p>}
      {!employee.is_deleted&&prefs&&<form onSubmit={e=>{e.preventDefault();run(()=>api.patch(path+'/preferences',prefs),'Preferences saved.')}}><fieldset disabled={busy}><legend>Preferences</legend><label>Default language<select value={prefs.default_language} onChange={e=>setPrefs({...prefs,default_language:e.target.value})}>{SUPPORTED_LANGUAGES.map(l=><option key={l.value} value={l.value}>{l.label}</option>)}</select></label><label><input type="checkbox" checked={prefs.automatic_backup_enabled} onChange={e=>setPrefs({...prefs,automatic_backup_enabled:e.target.checked})}/> Automatic backup</label><button>Save preferences</button></fieldset></form>}
      {!protectedRole&&<div className="employee-filters">{employee.is_deleted?<button disabled={busy} onClick={()=>status('restore')}>Restore employee</button>:<><button disabled={busy} onClick={()=>status(employee.is_active?'deactivate':'activate')}>{employee.is_active?'Deactivate':'Activate'}</button><button disabled={busy} onClick={()=>{setShowDeletion(true);setConfirmation('');run(async()=>{const {data}=await api.get(path+'/deletion-readiness');setReadiness(data)},'Deletion requirements checked.')}}>Review deletion</button>{employee.is_active&&<button disabled={busy} onClick={()=>run(()=>api.post(path+'/recover-assignments'),'Assignment permissions recovered.')}>Recover assignments</button>}</>}</div>}
      {showDeletion&& !protectedRole && !employee.is_deleted && <section aria-label="Review employee deletion">
        <h3>Delete employee</h3>
        <p>Deletion preserves historical documents and authorship. Deactivate this employee and transfer all client and case assignments first.</p>
        {readiness?<><p>Remaining clients: {readiness.workload.assigned_clients} · Remaining cases: {readiness.workload.assigned_cases}</p><p>{readiness.prerequisites_met?'Preliminary requirements met.':'Deletion requirements are not yet met.'}</p></>:<p>Deletion readiness unavailable or loading.</p>}
        <p role="status">Deletion is disabled until backend safety verification is complete.</p>
        <label>Type DELETE to confirm<input value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={busy}/></label>
        <button type="button" disabled={busy} onClick={()=>run(async()=>{const {data}=await api.get(path+'/deletion-readiness');setReadiness(data)},'Deletion requirements checked.')}>Refresh requirements</button>
        <button type="button" disabled>Delete employee</button>
        <button type="button" disabled={busy} onClick={()=>{setShowDeletion(false);setConfirmation('')}}>Cancel</button>
      </section>}
      {work&&(work.assigned_clients>0||work.assigned_cases>0)&&<div><h3>Reassign clients and cases</h3>{(memberPage===1||more)&&<button disabled={busy} onClick={loadMembers}>{memberPage===1?'Find recipients':'Load more employees'}</button>}<select aria-label="Recipient" value={target} onChange={e=>setTarget(e.target.value)}><option value="">Select employee</option>{members.map(m=><option key={m.id} value={m.id}>{m.first_name} {m.last_name} — {m.role_name}</option>)}</select><button disabled={!target||busy} onClick={()=>{if(window.confirm('Transfer all client and case assignments? Document ownership will not change.'))run(async()=>{const {data}=await api.post(path+'/reassign',{target_user_id:target});setWork(data.remaining)},'Assignments transferred.')}}>Transfer assignments</button></div>}
    </>}
    <button type="button" disabled={busy} onClick={close}>Close</button>
  </section></div>
}
