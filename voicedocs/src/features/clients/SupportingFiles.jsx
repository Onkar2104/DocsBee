import { useState } from 'react'
import { api, getApiErrorMessage } from '../../lib/api'
import { can, post, notify } from './clientsApi'
import { Loading, Pager } from './ClientControls'
import { useList } from './useList'
import { useMore } from './useMore'
import { More } from './More'

const categories = { identity:'Identity proof', address:'Address proof', certificate:'Certificate', agreement:'Agreement', evidence:'Case evidence', other:'Other' }
const MAX_SIZE = 25 * 1024 * 1024
function UploadForm({ client, user, close, saved }) {
  const [file,setFile]=useState(null), [category,setCategory]=useState('other'), [caseId,setCaseId]=useState('')
  const [page,setPage]=useState(1), [search,setSearch]=useState(''), [busy,setBusy]=useState(false), [progress,setProgress]=useState(0), [error,setError]=useState('')
  const cases=useList(can(user,'cases.view')?'/clients/'+client.id+'/cases':null,page,search)
  async function submit(e) {
    e.preventDefault()
    if (!file || !file.size || file.size>MAX_SIZE || !/\.(pdf|jpe?g|png)$/i.test(file.name)) {
      setError('Select a nonempty PDF, JPEG or PNG file up to 25 MB.'); return
    }
    setBusy(true);setProgress(0);setError('')
    const body=new FormData()
    body.append('file',file);body.append('category',category)
    if(caseId)body.append('case_id',caseId)
    try {
      const {data}=await api.post('/clients/'+client.id+'/files',body,{headers:{'Content-Type':'multipart/form-data'},timeout:180000,onUploadProgress:e=>{if(e.total)setProgress(Math.min(100,Math.round(e.loaded/e.total*100)))}})
      notify('success','Supporting file saved',data.backup_status==='backed_up'?'Encrypted Drive backup saved.':'Stored securely in database; Drive backup unavailable.')
      saved();close()
    } catch(e) { const message=getApiErrorMessage(e);setError(message);notify('error','Upload failed',message) }
    finally {setBusy(false)}
  }
  return <div className="cm-modal"><section role="dialog" aria-modal="true" aria-label="Upload supporting file"><form onSubmit={submit}>
    <h2>Upload supporting file</h2><p>PDF, JPEG or PNG · Maximum 25 MB</p>
    <label>File<input required type="file" accept=".pdf,.jpg,.jpeg,.png" disabled={busy} onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
    <label>Category<select disabled={busy} value={category} onChange={e=>setCategory(e.target.value)}>{Object.entries(categories).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    {can(user,'cases.view')&&<><label>Search cases<input disabled={busy} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></label>
    <label>Case (optional)<select disabled={busy||cases.loading||Boolean(cases.error)} value={caseId} onChange={e=>setCaseId(e.target.value)}><option value="">Client-level file</option>{caseId&&!cases.items.some(c=>c.id===caseId)&&<option value={caseId}>Selected case</option>}{cases.items.map(c=><option key={c.id} value={c.id}>{c.case_title}</option>)}</select></label>
    {cases.loading?<Loading/>:cases.error?<p role="alert">{cases.error}</p>:null}<Pager page={page} pagination={cases.pagination} change={v=>{if(!busy)setPage(v)}}/></>}
    {busy&&<div role="status"><progress max="100" value={progress}/><p>{progress===100?'Processing encrypted storage and backup…':progress+'% uploaded'}</p></div>}
    {error&&<p role="alert">{error}</p>}<div className="cm-row"><button className="primary-button" disabled={busy}>{busy?'Uploading…':'Upload'}</button><button type="button" disabled={busy} onClick={close}>Cancel</button></div>
  </form></section></div>
}
export default function SupportingFiles({client,user,compact=false}) {
  const [page,setPage]=useState(1),[archived,setArchived]=useState('active'),[revision,refresh]=useState(0),[upload,setUpload]=useState(false),[busy,setBusy]=useState(null)
  const path='/clients/'+client.id+'/files'
  const paged=useList(!compact&&can(user,'client_files.view')?path:null,page,'',archived,revision)
  const more=useMore(compact&&can(user,'client_files.view')?path:null,revision,archived)
  const data=compact?more:paged
  async function download(item) {
    setBusy(item.id)
    try {
      const response=await api.get(path+'/'+item.id+'/download',{responseType:'blob',timeout:120000})
      const url=URL.createObjectURL(response.data)
      const a=document.createElement('a');a.href=url;a.download=item.filename;document.body.appendChild(a);a.click();a.remove()
      window.setTimeout(()=>URL.revokeObjectURL(url),30000)
      notify('success','Download started')
    } catch(e) {let message=getApiErrorMessage(e);try{if(e.response?.data instanceof Blob){const detail=JSON.parse(await e.response.data.text()).detail;if(typeof detail==='string')message=detail}}catch{/* retain generic error */}notify('error','Download failed',message)}
    finally {setBusy(null)}
  }
  async function archive(item) {
    if(!window.confirm(item.is_archived?'Restore this supporting file?':'Archive this supporting file?'))return
    setBusy(item.id)
    try{await post(path+'/'+item.id+'/'+(item.is_archived?'restore':'archive'));setPage(1);refresh(v=>v+1);notify('success',item.is_archived?'File restored':'File archived')}
    catch(e){notify('error','Unable to update file',getApiErrorMessage(e))}finally{setBusy(null)}
  }
  return <section className="cm-panel cm-files"><div className="cm-row"><h2>{compact?'Client documents':'Supporting documents'}</h2>{can(user,'client_files.upload')&&!client.is_archived&&<button className="primary-button" onClick={()=>setUpload(true)}>+ Upload file</button>}</div>
    <p>Identity proofs, Aadhaar, PAN, certificates and other supporting files.</p>
    {can(user,'client_files.view')?<><div className="cm-row"><label>Show <select value={archived} onChange={e=>{setArchived(e.target.value);setPage(1)}}><option value="active">Active</option><option value="archived">Archived</option><option value="all">All files</option></select></label></div>
    {data.loading?<Loading/>:data.error?<div role="alert">{data.error} <button onClick={()=>refresh(v=>v+1)}>Retry</button></div>:<div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>File</th><th>Category</th><th>Association</th><th>Storage</th><th>Actions</th></tr></thead><tbody>{data.items.map(item=><tr key={item.id}><td><strong>{item.filename}</strong><small>{(item.file_size/1024/1024).toFixed(2)} MB · {new Date(item.created_at).toLocaleDateString()}</small></td><td>{categories[item.category]||item.category}</td><td>{item.case_id?'Case file':'Client file'}</td><td>{item.backup_status==='backed_up'?'Backed up':'Encrypted database'}{item.is_archived&&<small>Archived</small>}</td><td><div className="cm-row">{!item.is_archived&&<button disabled={Boolean(busy)} onClick={()=>download(item)}>{busy===item.id?'Working…':'Download'}</button>}{can(user,'client_files.manage')&&!client.is_archived&&<button disabled={Boolean(busy)} onClick={()=>archive(item)}>{item.is_archived?'Restore':'Archive'}</button>}</div></td></tr>)}{!data.items.length&&<tr><td colSpan={5}>No supporting files found.</td></tr>}</tbody></table></div>}
    {compact?<More data={more}/>:<Pager page={page} pagination={data.pagination} change={setPage}/>}</>:<p>You do not have permission to view supporting files.</p>}
    {upload&&<UploadForm client={client} user={user} close={()=>setUpload(false)} saved={()=>{setPage(1);setArchived('active');refresh(v=>v+1)}}/>}
  </section>
}
