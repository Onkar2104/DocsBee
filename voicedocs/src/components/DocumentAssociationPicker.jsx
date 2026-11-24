import { useEffect, useState } from 'react'
import { get, put, notify, can } from '../features/clients/clientsApi'
import { getApiErrorMessage } from '../lib/api'
import '../pages/clients.css'

function SearchSelect({ path, value, change, label, title, disabled }) {
 const [search,setSearch]=useState(''),[page,setPage]=useState(1),[rows,setRows]=useState([]),[next,setNext]=useState(false),[error,setError]=useState(''),[loading,setLoading]=useState(true)
 useEffect(()=>{let active=true;if(!path)return;get(path,{page,page_size:10,search,archived:'active'}).then(data=>{if(active){setRows(data.items);setNext(data.pagination.has_next);setError('')}}).catch(e=>{if(active)setError(getApiErrorMessage(e))}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[path,page,search])
 return <div className="cm-picker"><label>{label}<input disabled={disabled} placeholder={'Search '+label.toLowerCase()} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/><select disabled={disabled} value={value||''} onChange={e=>change(e.target.value||null)}><option value="">None</option>{value&&!rows.some(r=>r.id===value)&&<option value={value}>Current selection</option>}{rows.map(r=><option key={r.id} value={r.id}>{title(r)}</option>)}</select></label>{loading&&<small>Loading…</small>}{error&&<small role="alert">{error}</small>}<div className="cm-row"><button type="button" disabled={disabled||page===1} onClick={()=>setPage(p=>p-1)}>Previous</button><button type="button" disabled={disabled||!next} onClick={()=>setPage(p=>p+1)}>Next</button></div></div>
}
export default function DocumentAssociationPicker({ user, documentId, value, change, disabled }) {
 const [allowed,setAllowed]=useState(!documentId),[ready,setReady]=useState(!documentId),[busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{let active=true;if(documentId)get('/documents/'+documentId+'/association').then(data=>{if(active){change({client_id:data.client_id,case_id:data.case_id});setAllowed(data.can_manage);setReady(true)}}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[documentId,change])
 if(!can(user,'clients.view'))return null
 if(!ready)return <p>{error||'Loading document association…'}</p>
 return <details className="cm-association"><summary>Client and case (optional)</summary><SearchSelect path="/clients/" label="Client" value={value.client_id} title={r=>r.first_name+' '+r.last_name} disabled={disabled||busy||!allowed} change={id=>change({client_id:id,case_id:null})}/>{value.client_id&&can(user,'cases.view')&&<SearchSelect key={value.client_id} path={'/clients/'+value.client_id+'/cases'} label="Case" value={value.case_id} title={r=>r.case_title} disabled={disabled||busy||!allowed} change={id=>change({...value,case_id:id})}/>}
 {documentId&&allowed&&<button type="button" disabled={busy||disabled} onClick={async()=>{setBusy(true);try{await put('/documents/'+documentId+'/association',value);notify('success','Document association saved')}catch(e){notify('error','Unable to save association',getApiErrorMessage(e))}finally{setBusy(false)}}}>{busy?'Saving…':'Save association'}</button>}</details>
}
