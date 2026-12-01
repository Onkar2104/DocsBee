import { useEffect, useState } from 'react'
import { logsbeeApi } from '../../lib/logsbeeApi'
import { getApiErrorMessage } from '../../lib/api'
import { Search, RefreshCw } from 'lucide-react'
import { Loading, Pager } from '../clients/ClientControls'
import StorageConfirm from '../../components/StorageConfirm'
import '../../pages/storageRedesign.css'

export default function EmployeeInvitations({refreshRevision=0}) {
  const [search,setSearch]=useState('')
  const [status,setStatus]=useState('all')
  const [page,setPage]=useState(1)
  const [revision,setRevision]=useState(0)
  const [result,setResult]=useState(null)
  const [busy,setBusy]=useState(false),[confirm,setConfirm]=useState(null)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [clock,setClock]=useState(()=>Date.now())
  const key=JSON.stringify([search,status,page,revision,refreshRevision])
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
    if(busy)return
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
    <header className="mg-panel-head"><div><h2>Invitations {data&&<span className="mg-count">{data.pagination.total_records}</span>}</h2><p>Track pending and accepted user invitations.</p></div></header><div className="employee-filters">
      <label className="mg-search"><Search size={17}/><input aria-label="Search invitations" placeholder="Search name or email" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></label>
      <select aria-label="Invitation status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}>{['all','pending','expired','accepted'].map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select>
      <button type="button" className="mg-icon-btn" aria-label="Refresh invitations" disabled={busy} onClick={refresh}><RefreshCw size={17}/></button>
    </div>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!current?<Loading/>:current.error?<p role="alert">{current.error} <button onClick={refresh}>Retry</button></p>:<>
      <div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Invited user</th><th>Status</th><th>Last sent</th><th>Actions</th></tr></thead><tbody>
      {data.items.map(row=>{
        const remaining=Math.max(0,row.resend_after-Math.max(0,Math.floor((clock-current.received)/1000)))
        const state=row.status==='pending'&&Date.parse(row.expires_at)<=clock?'expired':row.status
        return <tr key={row.id}><td><div className="employee-identity"><span className="employee-avatar">{row.first_name?.[0]}{row.last_name?.[0]}</span><div><strong>{row.first_name} {row.last_name}</strong><small>{row.email}</small></div></div></td><td><span className={'employee-status '+(state==='accepted'?'active':state==='expired'?'deleted':'inactive')}>{state}</span></td><td>{new Date(row.sent_at).toLocaleString()}</td><td>{state==='accepted'?'Accepted':<div className="employee-filters"><button disabled={busy||remaining>0} onClick={()=>act(row,false)}>{remaining>0?'Resend in '+remaining+'s':'Resend OTP'}</button><button disabled={busy} onClick={()=>setConfirm(row)}>Cancel invitation</button></div>}</td></tr>
      })}
      {!data.items.length&&<tr><td colSpan={4}>No invitations found.</td></tr>}
      </tbody></table></div>
      <Pager profileLayout page={page} pagination={data.pagination} recordCount={data.items.length} disabled={busy} change={setPage}/>
    </>}
    {confirm&&<StorageConfirm title="Cancel invitation?" message={'Cancel the invitation for '+confirm.email+'? The existing OTP will no longer be valid.'} confirmLabel="Cancel invitation" danger onCancel={()=>setConfirm(null)} onConfirm={()=>{const row=confirm;setConfirm(null);void act(row,true)}}/>}
  </section>
}
