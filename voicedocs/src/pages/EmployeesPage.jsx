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

function EmployeeDirectory() {
  const { user } = useAuth()
  const [manage,setManage]=useState(null)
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
        {data.items.map(e => <tr key={e.id}><td><div className="employee-identity"><span className="employee-avatar">{(e.first_name || '?')[0]}{(e.last_name || '')[0]}</span><div><strong>{e.first_name} {e.last_name}</strong><small>{e.email}</small></div></div></td><td>{e.role_name || 'Unassigned'}</td><td><span className={'employee-status '+(e.is_deleted?'deleted':e.is_active?'active':'inactive')}>{e.is_deleted?'Deleted':e.is_active?'Active':'Inactive'}</span></td><td><button onClick={()=>setManage({employee:e})}>Manage</button></td></tr>)}
        {!data.items.length && <tr><td colSpan={4}>No employees found.</td></tr>}
      </tbody></table></div>
      {(page>1 || data.pagination.has_next) && <div className="employee-pagination"><button disabled={page===1} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page} of {Math.max(1,data.pagination.total_pages)}</span><button disabled={!data.pagination.has_next} onClick={()=>setPage(v=>v+1)}>Next</button></div>}
    </>}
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
