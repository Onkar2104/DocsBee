import { useEffect, useState } from 'react'
import { logsbeeApi } from '../../lib/logsbeeApi'
import { getApiErrorMessage } from '../../lib/api'
import EmployeeManage from './EmployeeManage'

export default function EmployeeInvitations({user}) {
  const [search,setSearch]=useState('')
  const [status,setStatus]=useState('all')
  const [page,setPage]=useState(1)
  const [revision,setRevision]=useState(0)
  const [result,setResult]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [invite,setInvite]=useState(false)
  const [clock,setClock]=useState(()=>Date.now())
  const key=JSON.stringify([search,status,page,revision])
  useEffect(()=>{
    const timer=setInterval(()=>setClock(Date.now()),1000)
    return ()=>clearInterval(timer)
  },[])
  useEffect(()=>{
    let active=true
    const timer=setTimeout(()=>{
      logsbeeApi.get('/employees/invite',{params:{search,status,page,page_size:10}})
        .then(({data})=>{if(active)setResult({key,data,received:Date.now()})})
        .catch(e=>{if(active)setResult({key,error:getApiErrorMessage(e)})})
    },250)
    return ()=>{active=false;clearTimeout(timer)}
  },[key,search,status,page])
  const current=result?.key===key?result:null
  const data=current?.data
  const refresh=()=>setRevision(v=>v+1)
  async function act(row,cancel){
    if(cancel&&!window.confirm('Cancel this invitation? The existing OTP will no longer be valid.'))return
    setBusy(true);setError('');setNotice('')
    try{
      if(cancel)await logsbeeApi.delete('/employees/invite/'+row.id)
      else await logsbeeApi.post('/employees/invite/'+row.id+'/resend')
      setNotice(cancel?'Invitation cancelled.':'OTP resent.')
      if(cancel&&data.items.length===1&&page>1)setPage(v=>v-1)
    }catch(e){setError(getApiErrorMessage(e))}
    finally{refresh();setBusy(false)}
  }
  return <section className="cm-panel employee-directory">
    <div className="employee-filters">
      <button className="primary-button" disabled={busy} onClick={()=>setInvite(true)}>+ Invite employee</button>
      <input aria-label="Search invitations" placeholder="Search name or email" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/>
      <select aria-label="Invitation status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}>{['all','pending','expired','accepted'].map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select>
      <button disabled={busy} onClick={refresh}>Refresh</button>
    </div>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!current?<p role="status">Loading invitations…</p>:current.error?<p role="alert">{current.error} <button onClick={refresh}>Retry</button></p>:<>
      <p>{data.pagination.total_records} invitations</p>
      <div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Employee</th><th>Status</th><th>Last sent</th><th>Actions</th></tr></thead><tbody>
      {data.items.map(row=>{
        const remaining=Math.max(0,row.resend_after-Math.max(0,Math.floor((clock-current.received)/1000)))
        const state=row.status==='pending'&&Date.parse(row.expires_at)<=clock?'expired':row.status
        return <tr key={row.id}><td><div className="employee-identity"><span className="employee-avatar">{row.first_name?.[0]}{row.last_name?.[0]}</span><div><strong>{row.first_name} {row.last_name}</strong><small>{row.email}</small></div></div></td><td><span className={'employee-status '+(state==='accepted'?'active':state==='expired'?'deleted':'inactive')}>{state}</span></td><td>{new Date(row.sent_at).toLocaleString()}</td><td>{state==='accepted'?'Accepted':<div className="employee-filters"><button disabled={busy||remaining>0} onClick={()=>act(row,false)}>{remaining>0?'Resend in '+remaining+'s':'Resend OTP'}</button><button disabled={busy} onClick={()=>act(row,true)}>Cancel invitation</button></div>}</td></tr>
      })}
      {!data.items.length&&<tr><td colSpan={4}>No invitations found.</td></tr>}
      </tbody></table></div>
      {(page>1||data.pagination.has_next)&&<div className="employee-pagination"><button disabled={busy||page===1} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page} of {Math.max(1,data.pagination.total_pages)}</span><button disabled={busy||!data.pagination.has_next} onClick={()=>setPage(v=>v+1)}>Next</button></div>}
    </>}
    {invite&&<EmployeeManage user={user} close={()=>{setInvite(false);refresh()}} refresh={refresh}/>}
  </section>
}
