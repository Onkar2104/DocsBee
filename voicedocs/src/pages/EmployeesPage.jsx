import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Users, ShieldCheck, History, Mail } from 'lucide-react'
import WorkspaceSidebar from '../components/WorkspaceSidebar'
import { useAuth } from '../context/useAuth'
import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import EmployeeInvitations from '../features/current-user/EmployeeInvitations'
import EmployeeActivity from '../features/current-user/EmployeeActivity'
import EmployeeManage from '../features/current-user/EmployeeManage'
import OrganizationManagement from '../features/current-user/OrganizationManagement'
import { logsbeeApi } from '../lib/logsbeeApi'
import './clients.css'
import './employees.css'

function ChangeRole({employee,user,close,saved}) {
  const [roles,setRoles]=useState(null)
  const [selected,setSelected]=useState(employee.user_role_id||'')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let active=true
    logsbeeApi.get('/roles/').then(({data})=>{
      if(active)setRoles(data.filter(r=>!r.is_deleted&&!['admin','super admin'].includes(r.name.trim().toLowerCase())&&((!r.is_system_role&&r.account_id===user.account_id)||(r.is_system_role&&r.account_id==null&&r.name.trim().toLowerCase()==='user'))))
    }).catch(e=>{if(active)setError(typeof e.response?.data?.detail==='string'?e.response.data.detail:'Unable to load roles.')})
    return()=>{active=false}
  },[user.account_id,retry])
  const role=roles?.find(r=>r.id===selected)
  async function save(e){
    e.preventDefault()
    if(!role||selected===employee.user_role_id||busy)return
    setBusy(true);setError('')
    try{await logsbeeApi.patch('/employees/'+employee.id,{user_role_id:selected});saved()}
    catch(e){setError(typeof e.response?.data?.detail==='string'?e.response.data.detail:'Unable to change role.')}
    finally{setBusy(false)}
  }
  return <div className="cm-modal"><section role="dialog" aria-modal="true" aria-label="Change employee role"><h2>Change role</h2><p>{employee.first_name} {employee.last_name} · Current role: {employee.role_name||'Unassigned'}</p><form onSubmit={save}>
    {error&&<p role="alert">{error}</p>}
    {!roles?<><p>{error?'Roles unavailable.':'Loading roles…'}</p>{error&&<button type="button" onClick={()=>{setError('');setRetry(v=>v+1)}}>Retry</button>}</>:<label>New role<select required disabled={busy} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select role</option>{roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
    {role&&<><h3>Role permissions</h3>{role.permissions?.length?<ul>{role.permissions.map(p=><li key={p.id||p.code}>{p.name||p.code}</li>)}</ul>:<p>No explicit permissions listed.</p>}{!role.permissions?.some(p=>p.code==='clients.view')||!role.permissions?.some(p=>p.code==='cases.view')?<p>This role may not allow viewing assigned clients or cases.</p>:null}</>}
    <p>Existing assignments remain unchanged. The employee must sign in again after a role change.</p>
    <button className="primary-button" disabled={busy||!role||selected===employee.user_role_id}>{busy?'Saving…':'Save role'}</button> <button type="button" disabled={busy} onClick={close}>Cancel</button>
  </form></section></div>
}
function EmployeeDirectory() {
  const { user } = useAuth()
  const [manage,setManage]=useState(null)
  const [roleEmployee,setRoleEmployee]=useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('current')
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState(null)
  const key = JSON.stringify([search, status, page, retry])
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      logsbeeApi.get('/employees/', { params: { search, status, page, page_size: 10 } })
        .then(({ data }) => { if (active) setResult({ key, data }) })
        .catch(error => { if (active) setResult({ key, error: typeof error.response?.data?.detail === 'string' ? error.response.data.detail : 'Unable to load employees.' }) })
    }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [key, search, status, page])
  const current = result?.key === key ? result : null
  const data = current?.data
  return <section className="cm-panel employee-directory">
    <div className="employee-filters">
      <button className="primary-button" onClick={()=>setManage({invite:true})}>+ Invite employee</button>
      <input aria-label="Search employees" placeholder="Search name or email" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} />
      <select aria-label="Employee status" value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}>
        {['current','all','active','inactive','deleted'].map(s => <option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}
      </select>
    </div>
    {!current ? <p role="status">Loading employees…</p> : current.error ? <p role="alert">{current.error} <button onClick={() => setRetry(v => v+1)}>Retry</button></p> : <>
      <p>{data.pagination.total_records} employees</p>
      <div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Employee</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {data.items.map(e => <tr key={e.id}><td><div className="employee-identity"><span className="employee-avatar">{(e.first_name || '?')[0]}{(e.last_name || '')[0]}</span><div><strong>{e.first_name} {e.last_name}</strong><small>{e.email}</small></div></div></td><td>{e.role_name || 'Unassigned'}</td><td><span className={'employee-status '+(e.is_deleted?'deleted':e.is_active?'active':'inactive')}>{e.is_deleted?'Deleted':e.is_active?'Active':'Inactive'}</span></td><td><div className="cm-row"><button onClick={()=>setManage({employee:e})}>Manage</button>{!e.is_deleted&&e.id!==user.id&&!["admin","super admin"].includes(e.role_name?.trim().toLowerCase())&&<button onClick={()=>setRoleEmployee(e)}>Change role</button>}</div></td></tr>)}
        {!data.items.length && <tr><td colSpan={4}>No employees found.</td></tr>}
      </tbody></table></div>
      {(page>1 || data.pagination.has_next) && <div className="employee-pagination"><button disabled={page===1} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page} of {Math.max(1,data.pagination.total_pages)}</span><button disabled={!data.pagination.has_next} onClick={()=>setPage(v=>v+1)}>Next</button></div>}
    </>}
    {roleEmployee&&<ChangeRole employee={roleEmployee} user={user} close={()=>setRoleEmployee(null)} saved={()=>{setRoleEmployee(null);setRetry(v=>v+1)}}/>}
    {manage&&<EmployeeManage employee={manage.employee} user={user} close={()=>setManage(null)} refresh={()=>setRetry(v=>v+1)}/>}
  </section>
}

export default function EmployeesPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState('employees')
  if (!isOrganizationAdmin(user)) return <Navigate to="/" replace />
  return <main className="workspace-with-sidebar"><WorkspaceSidebar/><section className="cm workspace-page">
    <header className="workspace-page-heading"><h1>Employees</h1><p>Manage your organization and team.</p></header>
    <div className="profile-tabs" role="tablist" aria-label="Employee management">
      {[['employees','Employees',Users],['invitations','Invitations',Mail],['roles','Roles & Permissions',ShieldCheck],['activity','Activity log',History]].map(([id,label,Icon])=><button key={id} type="button" role="tab" aria-selected={tab===id} className={'profile-tab '+(tab===id?'active':'')} onClick={()=>setTab(id)}><Icon size={16}/>{label}</button>)}
    </div>
    {tab==='employees'?<EmployeeDirectory/>:tab==='invitations'?<EmployeeInvitations user={user}/>:tab==='roles'?<OrganizationManagement mode="roles" user={user}/>:<EmployeeActivity/>}
  </section></main>
}
