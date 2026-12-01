import { useEffect, useState } from 'react'
import { api, getApiErrorMessage } from '../../lib/api'
import { logsbeeApi } from '../../lib/logsbeeApi'
import { History, RefreshCw } from 'lucide-react'
import { Loading, Pager } from '../clients/ClientControls'

const labels = {
  employee_invitation_created:'Invitation created',
  employee_invitation_reissued:'Invitation OTP reissued',
  employee_invitation_accepted:'Invitation accepted',
  employee_role_changed:'User role changed',
  employee_profile_updated:'User profile updated',
  employee_activated:'User activated',
  employee_deactivated:'User deactivated',
  employee_restored:'User restored',
  employee_deleted:'User deleted',
  assignments_transferred:'Assignments transferred',
  preferences_updated:'Preferences updated',
}
function describe(row) {
  const d=row.details||{}
  if(row.action==='assignments_transferred')return `${d.clients??0} client and ${d.cases??0} case assignments transferred.`
  if(row.action==='employee_profile_updated')return 'Updated fields: '+(Array.isArray(d.fields)?d.fields.join(', '):'Not specified')
  if(row.action==='preferences_updated')return ['default_language','automatic_backup_enabled'].filter(k=>d.before?.[k]!==d.after?.[k]).map(k=>`${k==='default_language'?'Language':'Automatic backup'}: ${String(d.before?.[k])} → ${String(d.after?.[k])}`).join('; ')
  return ''
}
export default function EmployeeActivity({refreshRevision=0}){
  const [source,setSource]=useState('identity')
  const [page,setPage]=useState(1)
  const [retry,setRetry]=useState(0)
  const [result,setResult]=useState(null)
  const key=JSON.stringify([source,page,retry,refreshRevision])
  useEffect(()=>{
    let active=true
    async function load(){
      try{
        const client=source==='identity'?logsbeeApi:api
        const {data}=await client.get('/employees/activity',{params:{page,page_size:10}})
        const ids=[...new Set(data.items.flatMap(r=>[r.actor_id,r.employee_id]).filter(Boolean))]
        const names=Object.fromEntries(await Promise.all(ids.map(async id=>{
          try{const {data:e}=await logsbeeApi.get('/employees/'+encodeURIComponent(id));return [id,[e.first_name,e.last_name].filter(Boolean).join(' ')||id]}
          catch{return [id,id]}
        })))
        if(active)setResult({key,data,names})
      }catch(e){if(active)setResult({key,error:getApiErrorMessage(e)})}
    }
    load()
    return()=>{active=false}
  },[key,source,page])
  const current=result?.key===key?result:null
  return <section className="cm-panel"><header className="mg-panel-head"><div><h2>Activity log</h2><p>Review user management changes in your organization.</p></div></header>
    <div className="employee-filters"><label>Activity source <select value={source} onChange={e=>{setSource(e.target.value);setPage(1)}}><option value="identity">User accounts and roles</option><option value="workspace">Assignments and preferences</option></select></label><button type="button" className="mg-icon-btn" aria-label="Refresh activity" onClick={()=>setRetry(v=>v+1)}><RefreshCw size={17}/></button></div>
    {!current?<Loading/>:current.error?<p role="alert">{current.error} <button onClick={()=>setRetry(v=>v+1)}>Retry</button></p>:<>
      <div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Action</th><th>Performed by</th><th>User</th><th>Date and time</th></tr></thead><tbody>{current.data.items.map(r=><tr key={r.id}><td><div className="employee-identity"><span className="mg-symbol"><History size={18}/></span><div><strong>{labels[r.action]||r.action}</strong><small>{describe(r)}</small></div></div></td><td>{current.names[r.actor_id]||r.actor_id||'—'}</td><td>{current.names[r.employee_id]||r.employee_id||'—'}</td><td>{Number.isNaN(Date.parse(r.created_at))?'Unknown':new Date(r.created_at).toLocaleString()}</td></tr>)}{!current.data.items.length&&<tr><td colSpan={4}>No activity recorded.</td></tr>}</tbody></table></div>
      <Pager profileLayout page={page} pagination={current.data.pagination} recordCount={current.data.items.length} change={setPage}/>
    </>}
  </section>
}
