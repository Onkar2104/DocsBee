import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import WorkspaceSidebar from '../components/WorkspaceSidebar'
import { useAuth } from '../context/useAuth'
import { can, post, patch, notify } from '../features/clients/clientsApi'
import { Filters, Loading, Pager, RecordForm } from '../features/clients/ClientControls'
import { useList } from '../features/clients/useList'
import { getApiErrorMessage } from '../lib/api'
import './clients.css'
export const clientFields = [['first_name','First name','text',true],['last_name','Last name','text',true],['phone_number','Phone number','tel',true],['email','Email','email']]
export default function ClientsPage() {
  const { user } = useAuth()
  const [page,setPage] = useState(1), [search,setSearch] = useState(''), [archived,setArchived] = useState('active'), [revision,refresh] = useState(0), [edit,setEdit] = useState(null), [busy,setBusy] = useState(false)
  const view = can(user,'clients.view')
  const data = useList(view ? '/clients/' : null,page,search,archived,revision)
  async function archive(c) {
    if (!window.confirm(c.is_archived ? 'Restore this client?' : 'Archive this client? Existing records will be preserved.')) return
    setBusy(true)
    try { await post('/clients/'+c.id+'/'+(c.is_archived?'restore':'archive')); refresh(v=>v+1); notify('success', 'Client updated') }
    catch(e) { notify('error','Unable to update client',getApiErrorMessage(e)) } finally { setBusy(false) }
  }
  return <main className="workspace-with-sidebar"><WorkspaceSidebar/><section className="workspace-page cm"><header className="workspace-page-heading"><h1>Clients</h1><p>Manage your clients and their legal cases.</p></header>{can(user,'clients.create') && <button className="primary-button" onClick={()=>setEdit({})}>+ Add client</button>}{view ? <><Filters search={search} setSearch={v=>{setSearch(v);setPage(1)}} archived={archived} setArchived={v=>{setArchived(v);setPage(1)}}/>{data.loading ? <Loading/> : data.error ? <p role="alert">{data.error}</p> : <div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Client name</th><th>Phone</th><th>Email</th><th>Status</th><th>Actions</th></tr></thead><tbody>{data.items.map(c=><tr key={c.id}><td><Link to={'/clients/'+c.id}><h3>{c.first_name} {c.last_name}</h3></Link></td><td>{c.phone_number}</td><td>{c.email || '—'}</td><td><span className="cm-status">{c.is_archived?'Archived':'Active'}</span></td><td><div className="cm-row">{can(user,'clients.update')&&!c.is_archived&&<button onClick={()=>setEdit(c)}>Edit</button>}{can(user,'clients.archive')&&<button disabled={busy} onClick={()=>archive(c)}>{c.is_archived?'Restore':'Archive'}</button>}</div></td></tr>)}{!data.items.length&&<tr><td colSpan={5}>No clients found.</td></tr>}</tbody></table></div>}<Pager page={page} pagination={data.pagination} change={setPage}/></> : <p>You do not have permission to view clients.</p>}{edit&&<RecordForm initialPayments={isOrganizationAdmin(user)} fields={clientFields} initial={edit} close={()=>setEdit(null)} submit={async payload=>{if(edit.id) await patch('/clients/'+edit.id,payload);else await post('/clients/',payload);refresh(v=>v+1);notify('success','Client saved')}}/>}</section></main>
}
