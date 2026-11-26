import { useEffect, useState } from 'react'
import { logsbeeApi } from '../../lib/logsbeeApi'
import { getApiErrorMessage } from '../../lib/api'
import { Loading, Pager } from '../clients/ClientControls'
import { notify } from '../clients/clientsApi'

export default function OrganizationManagement({ mode, user }) {
  const [result,setResult]=useState(null),[error,setError]=useState(''),[revision,refresh]=useState(0)
  const [page,setPage]=useState(1),[search,setSearch]=useState(''),[edit,setEdit]=useState(null),[busy,setBusy]=useState(false)
  useEffect(()=>{
    let active=true
    Promise.all([logsbeeApi.get('/roles/'),logsbeeApi.get('/roles/permissions'),mode==='users'?logsbeeApi.get('/users/'):Promise.resolve({data:[]})])
      .then(([roles,permissions,users])=>{if(active){setResult({roles:roles.data,permissions:permissions.data,users:users.data});setError('')}})
      .catch(e=>{if(active)setError(getApiErrorMessage(e))})
    return()=>{active=false}
  },[mode,revision])
  async function createLawyerRole(){
    setBusy(true);setError('')
    try{
      const codes=['clients.view','clients.update','cases.view','cases.create','cases.update','client_files.view','client_files.upload','payments.view','payments.expenses.view','payments.receipts.view']
      const available=new Set(result.permissions.map(p=>p.code))
      if(codes.some(c=>!available.has(c)))throw new Error('Required lawyer permissions are missing from the server catalogue.')
      await logsbeeApi.post('/roles/',{name:'Lawyer',description:'Manage assigned clients and cases and their supporting documents.',permission_codes:codes})
      notify('success','Lawyer role created');refresh(v=>v+1)
    }catch(e){setError(e.response?getApiErrorMessage(e):e.message)}
    finally{setBusy(false)}
  }
  async function enableLawyerPayments(role){
    setBusy(true);setError('')
    try{
      const codes=['payments.view','payments.expenses.view','payments.receipts.view']
      if(codes.some(c=>!result.permissions.some(p=>p.code===c)))throw new Error('Payment permissions are not available yet.')
      await logsbeeApi.patch('/roles/'+role.id,{name:role.name,description:role.description||null,permission_codes:[...new Set([...role.permissions.map(p=>p.code),...codes])]})
      notify('success','Lawyer payment viewing enabled');refresh(v=>v+1)
    }catch(e){setError(e.response?getApiErrorMessage(e):e.message)}finally{setBusy(false)}
  }
  async function save(e){
    e.preventDefault();setBusy(true);setError('')
    try{
      if(mode==='users')await logsbeeApi.patch('/users/'+edit.id,{user_role_id:edit.user_role_id})
      else {
        const payload={name:edit.name.trim(),description:edit.description||null,permission_codes:edit.permission_codes}
        if(edit.id)await logsbeeApi.patch('/roles/'+edit.id,payload)
        else await logsbeeApi.post('/roles/',payload)
      }
      notify('success',mode==='users'?'User role updated':'Role saved');setEdit(null);refresh(v=>v+1)
    }catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
  }
  if(!result)return <section className="cm-panel">{error?<p role="alert">{error} <button onClick={()=>refresh(v=>v+1)}>Retry</button></p>:<Loading/>}</section>
  const roles=result.roles.filter(r=>!r.is_system_role&&r.account_id===user.account_id)
  const assignable=result.roles.filter(r=>roles.some(x=>x.id===r.id)||(r.is_system_role&&r.name.toLowerCase()==='user'))
  const rows=(mode==='users'?result.users.filter(u=>!u.is_deleted&&u.account_id===user.account_id):result.roles).filter(row=>(mode==='users'?[row.first_name,row.last_name,row.email].join(' '):row.name).toLowerCase().includes(search.toLowerCase()))
  const total=Math.max(1,Math.ceil(rows.length/10)),current=Math.min(page,total)
  return <section className="cm-panel"><div className="cm-row"><h2>{mode==='users'?'Organization users':'Roles & Permissions'}</h2>{mode==='roles'&&!result.roles.some(r=>r.name.trim().toLowerCase()==='lawyer')&&<button disabled={busy} onClick={createLawyerRole}>{busy?'Saving…':'Create Lawyer role'}</button>}{mode==='roles'&&<button className="primary-button" onClick={()=>{setError('');setEdit({name:'',description:'',permission_codes:[]})}}>+ Create role</button>}</div>
    <p>{mode==='users'?'Assign custom roles to existing organization members. Client access still requires a client assignment.':'Configure permissions for custom account roles. System roles are read-only.'}</p>
    <div className="cm-row"><input aria-label="Search" placeholder={mode==='users'?'Search users':'Search roles'} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></div>
    {error&&!edit&&<p role="alert">{error}</p>}
    <div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Name</th><th>{mode==='users'?'Email':'Permissions'}</th><th>{mode==='users'?'Role':'Type'}</th><th>Actions</th></tr></thead><tbody>{rows.slice((current-1)*10,current*10).map(row=>{
      const role=result.roles.find(r=>r.id===row.user_role_id)
      return <tr key={row.id}><td>{mode==='users'?row.first_name+' '+row.last_name:row.name}</td><td>{mode==='users'?row.email:row.permissions.length}</td><td>{mode==='users'?role?.name||'Unknown role':row.is_system_role?'System':'Custom'}</td><td>{mode==='users'?<button disabled={row.id===user.id||!role||role.name.toLowerCase()==='admin'} onClick={()=>{setError('');setEdit({id:row.id,user_role_id:row.user_role_id})}}>Change role</button>:!row.is_system_role&&<button onClick={()=>{setError('');setEdit({...row,permission_codes:row.permissions.map(p=>p.code)})}}>Edit permissions</button>}{mode==='roles'&&!row.is_system_role&&row.account_id===user.account_id&&row.name.trim().toLowerCase()==='lawyer'&&['payments.view','payments.expenses.view','payments.receipts.view'].some(c=>!row.permissions.some(p=>p.code===c))&&<button disabled={busy} onClick={()=>enableLawyerPayments(row)}>Enable payment viewing</button>}</td></tr>
    })}{!rows.length&&<tr><td colSpan={4}>No records found.</td></tr>}</tbody></table></div>
    <Pager page={current} pagination={{total_pages:total,has_previous:current>1,has_next:current<total}} change={setPage}/>
    {edit&&<div className="cm-modal"><section role="dialog" aria-modal="true" aria-label={mode==='users'?'Change role':'Edit role'}><form onSubmit={save}><h2>{mode==='users'?'Change user role':edit.id?'Edit role':'Create role'}</h2>
    {mode==='users'?<label>Role<select required disabled={busy} value={edit.user_role_id} onChange={e=>setEdit({...edit,user_role_id:e.target.value})}>{assignable.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>:<>
      <label>Role name<input required minLength={2} maxLength={50} disabled={busy} value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})}/></label>
      <label>Description<textarea disabled={busy} value={edit.description||''} onChange={e=>setEdit({...edit,description:e.target.value})}/></label>
      <fieldset disabled={busy}><legend>Permissions</legend>{result.permissions.map(p=><label className="cm-permission" key={p.code}><input type="checkbox" checked={edit.permission_codes.includes(p.code)} onChange={e=>setEdit({...edit,permission_codes:e.target.checked?[...edit.permission_codes,p.code]:edit.permission_codes.filter(c=>c!==p.code)})}/><span>{p.name}<small>{p.code} — {p.description}</small></span></label>)}</fieldset>
    </>}
    {error&&<p role="alert">{error}</p>}<div className="cm-row"><button className="primary-button" disabled={busy||mode==='users'&&!assignable.some(r=>r.id===edit.user_role_id)}>{busy?'Saving…':'Save'}</button><button type="button" disabled={busy} onClick={()=>{setEdit(null);setError('')}}>Cancel</button></div></form></section></div>}
  </section>
}
