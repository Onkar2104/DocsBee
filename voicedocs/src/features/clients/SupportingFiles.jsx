import { useEffect, useState } from 'react'
import { FileText, Plus, Download, Archive, UploadCloud } from 'lucide-react'
import { Link } from 'react-router-dom'
import ProfileActions from './ProfileActions'
import { api, getApiErrorMessage, getApiFieldErrors } from '../../lib/api'
import { can, get, post, notify } from './clientsApi'
import { Loading, Pager } from './ClientControls'
import { useList } from './useList'
import { useMore } from './useMore'
import { More } from './More'
import '../../components/forms/validation.css'

const categories = { identity:'Identity proof', address:'Address proof', certificate:'Certificate', agreement:'Agreement', evidence:'Case evidence', other:'Other' }
const MAX_SIZE = 25 * 1024 * 1024
const fileIssue=file=>!file?'Select a file to upload.':!file.size||file.size>MAX_SIZE||!/\.(pdf|jpe?g|png)$/i.test(file.name)?'Select a nonempty PDF, JPEG or PNG file up to 25 MB.':''
function UploadForm({ client, user, close, saved, fixedCaseId }) {
  const [file,setFile]=useState(null), [category,setCategory]=useState('other'), [caseId,setCaseId]=useState('')
  const [busy,setBusy]=useState(false), [progress,setProgress]=useState(0), [error,setError]=useState('')
  const [fileError,setFileError]=useState(''),[caseError,setCaseError]=useState('')
  const casePath=!fixedCaseId&&can(user,'cases.view')?'/clients/'+client.id+'/cases':null
  const [caseResult,setCaseResult]=useState(null)
  const cases=caseResult?.path===casePath?caseResult:{items:[],loading:Boolean(casePath),error:''}
  useEffect(()=>{
    if(!casePath)return
    let active=true
    const controller=new AbortController()
    async function load(){
      try{
        const items=[]
        let page=1, data
        do{
          data=await get(casePath,{page,page_size:10,archived:'active'},{signal:controller.signal})
          items.push(...data.items)
          page++
        }while(active&&(data.pagination?.has_next||page<=Number(data.pagination?.total_pages||0)))
        if(active)setCaseResult({path:casePath,items:[...new Map(items.map(item=>[item.id,item])).values()],loading:false,error:''})
      }catch(e){if(active)setCaseResult({path:casePath,items:[],loading:false,error:getApiErrorMessage(e)})}
    }
    load()
    return()=>{active=false;controller.abort()}
  },[casePath])
  async function submit(e) {
    e.preventDefault()
    if(busy)return
    const issue=fileIssue(file);setFileError(issue);setCaseError('')
    if(issue)return
    setBusy(true);setProgress(0);setError('')
    const body=new FormData()
    body.append('file',file);body.append('category',category)
    if(fixedCaseId||caseId)body.append('case_id',fixedCaseId||caseId)
    try {
      const {data}=await api.post('/clients/'+client.id+'/files',body,{headers:{'Content-Type':'multipart/form-data'},timeout:180000,onUploadProgress:e=>{if(e.total)setProgress(Math.min(100,Math.round(e.loaded/e.total*100)))}})
      notify('success','Supporting file saved',data.backup_status==='backed_up'?'Encrypted Drive backup saved.':'Stored securely in database; Drive backup unavailable.')
      saved();close()
    } catch(e) { const message=getApiErrorMessage(e);const fields=getApiFieldErrors(e);if(fields.file||[413,415].includes(e.response?.status))setFileError(fields.file||message);else if(fields.case_id&&!fixedCaseId)setCaseError(fields.case_id);else setError(message);notify('error','Upload failed',message) }
    finally {setBusy(false)}
  }
  return <div className="cm-modal"><section role="dialog" aria-modal="true" aria-label="Upload supporting file" className="supporting-upload-dialog"><form noValidate onSubmit={submit}>
    <h2>Upload supporting file</h2><p className="supporting-upload-hint">PDF, JPEG or PNG · Maximum 25 MB</p>
    <label className="supporting-file-picker">File<span className="supporting-file-box"><UploadCloud size={24} aria-hidden="true"/><span className="supporting-file-name">{file?file.name:"Select a supporting file"}</span><input aria-label="Choose supporting file" required aria-invalid={Boolean(fileError)} aria-describedby={fileError?"supporting-file-error":undefined} type="file" accept=".pdf,.jpg,.jpeg,.png" disabled={busy} onBlur={()=>setFileError(fileIssue(file))} onChange={e=>{const next=e.target.files?.[0]||null;setFile(next);setFileError(fileIssue(next));setError("")}}/></span>{fileError&&<small className="validation-field-error" id="supporting-file-error" role="alert">{fileError}</small>}</label>
    <label>Category<select disabled={busy} value={category} onChange={e=>setCategory(e.target.value)}>{Object.entries(categories).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    {!fixedCaseId&&can(user,'cases.view')&&<>
    <label>Case (optional)<select data-validation-field="case_id" aria-invalid={Boolean(caseError)} aria-describedby={caseError?"supporting-case-error":undefined} disabled={busy||cases.loading||Boolean(cases.error)} value={caseId} onChange={e=>{setCaseId(e.target.value);setCaseError('')}}><option value="">Client-level file</option>{caseId&&!cases.items.some(c=>c.id===caseId)&&<option value={caseId}>Selected case</option>}{cases.items.map(c=><option key={c.id} value={c.id}>{c.case_title}</option>)}</select>{caseError&&<small className="validation-field-error" id="supporting-case-error" role="alert">{caseError}</small>}</label>
    {cases.loading?<Loading/>:cases.error?<p role="alert">{cases.error}</p>:null}</>}
    {busy&&<div role="status"><progress max="100" value={progress}/><p>{progress===100?'Processing encrypted storage and backup…':progress+'% uploaded'}</p></div>}
    {error&&<p role="alert">{error}</p>}<div className="supporting-upload-actions"><button className="primary-button" disabled={busy}>{busy?'Uploading…':'Upload'}</button><button type="button" disabled={busy} onClick={close}>Cancel</button></div>
  </form></section></div>
}
export default function SupportingFiles({client,user,compact=false,profileLayout=false,caseWorkspace=false,caseId}) {
  const [page,setPage]=useState(1),[revision,refresh]=useState(0),[upload,setUpload]=useState(false),[busy,setBusy]=useState(null),[archiveFilter,setArchiveFilter]=useState('all'),[query,setQuery]=useState('')
  const path='/clients/'+client.id+'/files'
  const paged=useList((!compact||profileLayout)&&can(user,'client_files.view')?path:null,page,'',caseWorkspace?archiveFilter:'all',revision)
  const more=useMore(compact&&!profileLayout&&can(user,'client_files.view')?path:null,revision,'all')
  const data=compact&&!profileLayout?more:paged
  // File metadata contains case_id but not necessarily the case name.
  // Resolve only the distinct visible cases on the current page, using the
  // same permission-scoped case API as the existing case detail screen.
  const caseIds=profileLayout&&can(user,'cases.view')&&!data.loading&&!data.error
    ?[...new Set(data.items.filter(item=>item.case_id&&!item.case_title).map(item=>item.case_id))].sort():[]
  const caseKey=JSON.stringify(caseIds)
  const [caseNames,setCaseNames]=useState(null)
  useEffect(()=>{
    const ids=JSON.parse(caseKey)
    if(!ids.length)return
    let active=true
    Promise.all(ids.map(async id=>{
      try{const item=await get('/cases/'+id);return [id,item.case_title||'']}
      catch{return [id,'']}
    })).then(entries=>{if(active)setCaseNames({key:caseKey,revision,names:Object.fromEntries(entries)})})
    return()=>{active=false}
  },[caseKey,revision])
  const resolvedNames=caseNames?.key===caseKey&&caseNames.revision===revision?caseNames.names:{}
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
  const visibleFiles=caseWorkspace?data.items.filter(item=>[item.filename,item.category,categories[item.category],item.case_title,resolvedNames[item.case_id]].some(v=>String(v||'').toLowerCase().includes(query.toLowerCase()))):data.items
  if(profileLayout)return <section className="vp-section vp-files">
    <header className="vp-heading"><div><h2>Client documents</h2><p>Securely manage supporting files and case evidence.</p></div>{can(user,'client_files.upload')&&!client.is_archived&&<button className="primary-button" type="button" onClick={()=>setUpload(true)}><Plus size={17}/> Upload file</button>}</header>
    <p className="vp-note"><FileText size={17}/> PDF, JPEG and PNG files · Maximum 25 MB per file</p>{caseWorkspace&&can(user,'client_files.view')&&<><div className="vp-case-filters"><label className="vp-search"><input aria-label="Search files on current page" placeholder="Search files on this page…" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="File archive status" value={archiveFilter} onChange={e=>{setArchiveFilter(e.target.value);setPage(1);setQuery('')}}><option value="all">All files</option><option value="active">Active files</option><option value="archived">Archived files</option></select></div><p className="v2-filter-note">Search applies to the current page; archive filter applies to all files.</p></>}
    {can(user,'client_files.view')?<>{data.loading?<Loading/>:data.error?<div role="alert">{data.error} <button type="button" onClick={()=>refresh(v=>v+1)}>Retry</button></div>:<>
      <div className="vp-records"><div className="vp-file-head"><span>File name</span><span>Association</span><span>Storage</span><span>Actions</span></div>
      {visibleFiles.map(item=><article className="vp-file-row" key={item.id}>
        <div className="vp-record-main"><span className="vp-record-icon"><FileText size={19}/></span><div><strong>{item.filename}</strong><small>{categories[item.category]||item.category} · {(item.file_size/1024/1024).toFixed(2)} MB</small><small>{new Date(item.created_at).toLocaleDateString('en-IN')}</small></div></div>
        <div className="vp-file-association">{item.case_id?can(user,'cases.view')&&(item.case_title||resolvedNames[item.case_id])?<Link to={'/cases/'+item.case_id}>{item.case_title||resolvedNames[item.case_id]}</Link>:'Case file':'Client file'}</div>
        <div className="vp-file-storage"><span className={'vp-status '+(item.backup_status==='backed_up'?'vp-green':'vp-amber')}>{item.backup_status==='backed_up'?'Backed up':'Encrypted DB'}</span>{item.is_archived&&<small>Archived</small>}</div>
        {(!item.is_archived||can(user,'client_files.manage')&&!client.is_archived)&&<ProfileActions label={'Actions for '+item.filename}>
          {!item.is_archived&&<button type="button" disabled={Boolean(busy)} onClick={()=>download(item)}><Download size={15}/> {busy===item.id?'Working…':'Download'}</button>}
          {can(user,'client_files.manage')&&!client.is_archived&&<button type="button" disabled={Boolean(busy)} onClick={()=>archive(item)}><Archive size={15}/> {item.is_archived?'Restore':'Archive'}</button>}
        </ProfileActions>}
      </article>)}{!visibleFiles.length&&<p className="vp-empty">{data.items.length?'No matching files on this page.':'No supporting files found.'}</p>}</div>
      <Pager profileLayout recordCount={data.items.length} page={page} pagination={data.pagination} change={v=>{setPage(v);setQuery('')}}/>
    </>}</>:<p>You do not have permission to view supporting files.</p>}
    {upload&&<UploadForm fixedCaseId={caseId} client={client} user={user} close={()=>setUpload(false)} saved={()=>{setPage(1);refresh(v=>v+1)}}/>}
  </section>
  return <section className="cm-panel cm-files"><div className="cm-row"><h2>{compact?'Client documents':'Supporting documents'}</h2>{can(user,'client_files.upload')&&!client.is_archived&&<button className="primary-button" onClick={()=>setUpload(true)}>+ Upload file</button>}</div>
    <p>Identity proofs, Aadhaar, PAN, certificates and other supporting files.</p>
    {can(user,'client_files.view')?<>
    {data.loading?<Loading/>:data.error?<div role="alert">{data.error} <button onClick={()=>refresh(v=>v+1)}>Retry</button></div>:<div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>File</th><th>Category</th><th>Association</th><th>Storage</th><th>Actions</th></tr></thead><tbody>{data.items.map(item=><tr key={item.id}><td><strong>{item.filename}</strong><small>{(item.file_size/1024/1024).toFixed(2)} MB · {new Date(item.created_at).toLocaleDateString()}</small></td><td>{categories[item.category]||item.category}</td><td>{item.case_id?'Case file':'Client file'}</td><td>{item.backup_status==='backed_up'?'Backed up':'Encrypted database'}{item.is_archived&&<small>Archived</small>}</td><td><div className="cm-row">{!item.is_archived&&<button disabled={Boolean(busy)} onClick={()=>download(item)}>{busy===item.id?'Working…':'Download'}</button>}{can(user,'client_files.manage')&&!client.is_archived&&<button disabled={Boolean(busy)} onClick={()=>archive(item)}>{item.is_archived?'Restore':'Archive'}</button>}</div></td></tr>)}{!data.items.length&&<tr><td colSpan={5}>No supporting files found.</td></tr>}</tbody></table></div>}
    {compact?<More data={more}/>:<Pager page={page} pagination={data.pagination} change={setPage}/>}</>:<p>You do not have permission to view supporting files.</p>}
    {upload&&<UploadForm fixedCaseId={caseId} client={client} user={user} close={()=>setUpload(false)} saved={()=>{setPage(1);refresh(v=>v+1)}}/>}
  </section>
}

