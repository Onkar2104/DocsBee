import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import WorkspaceSidebar from '../components/WorkspaceSidebar'
import { useAuth } from '../context/useAuth'
import { can, get, post, patch, put, remove, members, member, notify } from '../features/clients/clientsApi'
import { Loading, Pager, RecordForm } from '../features/clients/ClientControls'
import { useList } from '../features/clients/useList'
import { getApiErrorMessage } from '../lib/api'
import './clients.css'
import './cases.css'

const statuses={active:'Active',pending:'Pending',on_hold:'On hold',closed:'Closed'}
const types=['Civil','Criminal','Family','Divorce','Property dispute','Cheque bounce','Consumer','Labour','Corporate','Taxation','Constitutional','Other']
const fields=[['case_title','Case title','text',true],['case_type','Case type','text',true],['case_number','Case number'],['court_name','Court name'],['description','Description','textarea'],['status','Status','status',true],['filing_date','Filing date','date'],['next_hearing_date','Next hearing date','date']]

function Name({id,client=false}){
 const [name,setName]=useState('')
 useEffect(()=>{let active=true;(client?get('/clients/'+id):member(id)).then(u=>{if(active)setName([u.first_name,u.last_name].filter(Boolean).join(' ')||u.email||id)}).catch(()=>{});return()=>{active=false}},[id,client])
 return <span>{name||'—'}</span>
}
function LawyerPicker({selected,onChange,disabled}){
 const [search,setSearch]=useState(''),[page,setPage]=useState(1),[result,setResult]=useState(null),[error,setError]=useState(''),[loaded,setLoaded]=useState('')
 const key=JSON.stringify([search,page])
 useEffect(()=>{let active=true;members(page,search).then(data=>{if(active){setResult(data);setError('')}}).catch(e=>{if(active)setError(getApiErrorMessage(e))}).finally(()=>{if(active)setLoaded(key)});return()=>{active=false}},[page,search,key])
 return <fieldset disabled={disabled}><legend>Assign lawyers (optional)</legend><input aria-label="Search lawyers" placeholder="Search lawyers" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/>{loaded!==key?<Loading/>:error?<p role="alert">{error}</p>:<>{(result?.items||[]).map(u=><label className="cm-permission" key={u.id}><input type="checkbox" disabled={!u.can_view_clients||!u.can_view_cases} checked={selected.some(x=>x.id===u.id)} onChange={e=>onChange(e.target.checked?[...selected,u]:selected.filter(x=>x.id!==u.id))}/><span>{u.first_name} {u.last_name} — {u.role_name||'User'}{(!u.can_view_clients||!u.can_view_cases)&&<small>Missing client or case permission</small>}</span></label>)}<Pager page={page} pagination={result?.pagination||{}} change={setPage}/></>}<p>Selected: {selected.map(u=>u.first_name+' '+u.last_name).join(', ')||'None'}</p></fieldset>
}
function CreateCase({user,close,saved}){
 const [showLawyers,setShowLawyers]=useState(false)
 const [search,setSearch]=useState(''),[page,setPage]=useState(1),[client,setClient]=useState(null),[values,setValues]=useState({status:'pending'}),[lawyers,setLawyers]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[created,setCreated]=useState(null)
 const clients=useList('/clients/',page,search)
 async function save(e){
  e.preventDefault();setBusy(true);setError('')
  try{
   const item=created||await post('/clients/'+client.id+'/cases',Object.fromEntries(fields.map(([k])=>[k,values[k]||null])))
   setCreated(item)
   const failures=[]
   for(const lawyer of lawyers){try{await put('/cases/'+item.id+'/assignments/'+lawyer.id)}catch(err){failures.push(lawyer.first_name+': '+getApiErrorMessage(err))}}
   if(failures.length){setError('Case created. Retry failed assignments or open the case: '+failures.join('; '));return}
   saved(item)
  }catch(e){setError(getApiErrorMessage(e))}finally{setBusy(false)}
 }
 return <div className="cm-modal"><section role="dialog" aria-modal="true" aria-label="Create case"><form onSubmit={save}><h2>Create case</h2><fieldset disabled={busy||Boolean(created)}><legend>Basic information</legend><label>Client *</label><input placeholder="Search clients" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/>{clients.loading?<Loading/>:clients.error?<p role="alert">{clients.error}</p>:<><select required value={client?.id||''} onChange={e=>setClient(clients.items.find(c=>c.id===e.target.value)||null)}><option value="">Select client</option>{client&&!clients.items.some(c=>c.id===client.id)&&<option value={client.id}>{client.first_name} {client.last_name}</option>}{clients.items.map(c=><option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}</select><Pager page={page} pagination={clients.pagination} change={setPage}/></>}{fields.filter(([k])=>['case_title','case_type','status'].includes(k)).map(([k,label,type,required])=><label key={k}>{label}{required?' *':''}{k==='case_type'?<><input required list="case-types" maxLength={100} value={values[k]||''} onChange={e=>setValues({...values,[k]:e.target.value})}/><datalist id="case-types">{types.map(t=><option key={t} value={t}/>)}</datalist></>:type==='status'?<select value={values[k]} onChange={e=>setValues({...values,[k]:e.target.value})}>{Object.entries(statuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>:type==='textarea'?<textarea value={values[k]||''} onChange={e=>setValues({...values,[k]:e.target.value})}/>:<input required={required} type={type||'text'} value={values[k]||''} onChange={e=>setValues({...values,[k]:e.target.value})}/>}</label>)}<details className="case-extra"><summary>Additional details (optional)</summary>{fields.filter(([k])=>!['case_title','case_type','status'].includes(k)).map(([k,label,type])=><label key={k}>{label}{type==='textarea'?<textarea value={values[k]||''} onChange={e=>setValues({...values,[k]:e.target.value})}/>:<input type={type||'text'} value={values[k]||''} onChange={e=>setValues({...values,[k]:e.target.value})}/>}</label>)}</details></fieldset>{can(user,'clients.assign')&&<><button type="button" className="case-secondary" onClick={()=>setShowLawyers(v=>!v)} aria-expanded={showLawyers}>{showLawyers?'Hide lawyer selection':'Assign lawyers (optional)'} · {lawyers.length} selected</button>{showLawyers&&<LawyerPicker selected={lawyers} onChange={setLawyers} disabled={busy}/>}</>} {error&&<p role="alert">{error}</p>}<div className="cm-row"><button className="primary-button" disabled={busy||!client}>{busy?'Saving…':created?'Retry assignments':'Create case'}</button><button type="button" disabled={busy} onClick={()=>created?saved(created):close()}>{created?'Open saved case':'Cancel'}</button></div></form></section></div>
}
function Assignments({item}){
 const [page,setPage]=useState(1),[revision,refresh]=useState(0),[selected,setSelected]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const path='/cases/'+item.id+'/assignments',data=useList(path,page,'','active',revision)
 async function action(fn){setBusy(true);setError('');try{await fn()}catch(e){setError(getApiErrorMessage(e))}finally{refresh(v=>v+1);setBusy(false)}}
 return <section className="cm-panel"><h2>Assigned lawyers</h2>{data.loading?<Loading/>:data.error?<p role="alert">{data.error}</p>:data.items.map(a=><div className="cm-row" key={a.user_id}><Name id={a.user_id}/><button disabled={busy} onClick={()=>{if(window.confirm('Remove this case assignment?'))action(()=>remove(path+'/'+a.user_id))}}>Remove</button></div>)}<Pager page={page} pagination={data.pagination} change={setPage}/>{!item.is_archived&&<><LawyerPicker selected={selected} onChange={setSelected} disabled={busy}/><button disabled={busy||!selected.length} onClick={()=>action(async()=>{for(const u of selected)await put(path+'/'+u.id);setSelected([])})}>Assign selected lawyers</button></>}{error&&<p role="alert">{error}</p>}</section>
}
function CaseDetail({id,user}){
 const [item,setItem]=useState(null),[error,setError]=useState(''),[edit,setEdit]=useState(false),[showTeam,setShowTeam]=useState(false),[revision,refresh]=useState(0),[page,setPage]=useState(1)
 const docs=useList('/cases/'+id+'/documents',page)
 useEffect(()=>{let active=true;get('/cases/'+id).then(c=>{if(active)setItem(c)}).catch(e=>{if(active)setError(getApiErrorMessage(e))});return()=>{active=false}},[id,revision])
 if(error)return <p role="alert">{error}</p>
 if(!item)return <Loading/>
 return <><Link to="/cases">← Cases</Link><h1>{item.case_title}</h1><article className="cm-card"><p>{item.case_type} · {statuses[item.status]} · {item.case_number||'No case number'}</p><p>Client: <Link to={'/clients/'+item.client_id}><Name id={item.client_id} client/></Link></p><p>{item.court_name}</p><p>{item.description}</p><p>Filed: {item.filing_date||'—'} · Next hearing: {item.next_hearing_date||'—'}</p>{can(user,'cases.update')&&!item.is_archived&&<button onClick={()=>setEdit(true)}>Edit case</button>}</article>{can(user,'clients.assign')&&<div className="case-team"><button className="case-secondary" onClick={()=>setShowTeam(v=>!v)} aria-expanded={showTeam}>{showTeam?'Hide assigned lawyers':'Manage assigned lawyers'}</button>{showTeam&&<Assignments item={item}/>}</div>}<section className="cm-panel"><div className="cm-row"><h2>Case documents</h2>{!item.is_archived&&<Link to={'/documents/new?client_id='+item.client_id+'&case_id='+id}>+ New document</Link>}</div>{docs.loading?<Loading/>:docs.error?<p role="alert">{docs.error}</p>:<>{docs.items.map(d=><article className="cm-card" key={d.id}><Link to={'/documents/'+d.id}>{d.title}</Link></article>)}{!docs.items.length&&<p>No associated documents.</p>}</>}<Pager page={page} pagination={docs.pagination} change={setPage}/></section>{edit&&<RecordForm fields={fields} initial={item} close={()=>setEdit(false)} submit={async payload=>{await patch('/cases/'+id,payload);refresh(v=>v+1)}}/>}</>
}
function UnassociatedDocuments(){
 const [page,setPage]=useState(1),[search,setSearch]=useState('')
 const data=useList('/documents/unassociated',page,search)
 return <section className="cm-panel"><div className="cm-row"><h2>Documents without a case</h2><Link to="/documents/new">+ New document</Link><Link to="/documents">Full documents workspace</Link></div><input aria-label="Search documents" placeholder="Search documents" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/>{data.loading?<Loading/>:data.error?<p role="alert">{data.error}</p>:<div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Title</th><th>Updated</th></tr></thead><tbody>{data.items.map(d=><tr key={d.id}><td><Link to={'/documents/'+d.id}>{d.title}</Link></td><td>{d.updated_at?new Date(d.updated_at).toLocaleDateString():'—'}</td></tr>)}{!data.items.length&&<tr><td colSpan={2}>No documents without a case.</td></tr>}</tbody></table></div>}<Pager page={page} pagination={data.pagination} change={setPage}/></section>
}
function CaseList({user}){
 const [page,setPage]=useState(1),[search,setSearch]=useState(''),[status,setStatus]=useState(''),[revision,refresh]=useState(0),[create,setCreate]=useState(false),[tab,setTab]=useState(can(user,'cases.view')||can(user,'cases.create')?'cases':'documents')
 const data=useList(can(user,'cases.view')?'/cases':null,page,search,'active',revision,status)
 return <><header className="case-heading"><div><h1>Cases</h1><p>Find and manage your cases.</p></div>{tab==='cases'&&can(user,'cases.create')&&<button className="primary-button" onClick={()=>setCreate(true)}>+ New case</button>}</header><nav className="case-tabs" aria-label="Case workspace"><button type="button" onClick={()=>setTab('cases')} aria-pressed={tab==='cases'}>Cases</button><button type="button" onClick={()=>setTab('documents')} aria-pressed={tab==='documents'}>Other documents</button></nav>{tab==='documents'?<UnassociatedDocuments/>:<section className="cm-panel case-list"><div className="case-filters"><input aria-label="Search cases" placeholder="Search cases" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/><select aria-label="Case status" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">All statuses</option>{Object.entries(statuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>{!can(user,'cases.view')?<p>Case viewing permission required.</p>:data.loading?<Loading/>:data.error?<p role="alert">{data.error} <button onClick={()=>refresh(v=>v+1)}>Retry</button></p>:<div className="cm-table-wrap"><table className="cm-table"><thead><tr><th>Case</th><th>Client</th><th>Type</th><th>Status</th><th>Next hearing</th><th>Action</th></tr></thead><tbody>{data.items.map(c=><tr key={c.id}><td><Link className="case-title" to={'/cases/'+c.id}>{c.case_title}</Link><small>{c.case_number||''}</small></td><td><Name id={c.client_id} client/></td><td>{c.case_type}</td><td><span className={'case-status case-status-'+c.status}>{statuses[c.status]}</span></td><td>{c.next_hearing_date||'—'}</td><td><Link to={'/cases/'+c.id}>Open</Link></td></tr>)}{!data.items.length&&<tr><td colSpan={6}>No cases found.</td></tr>}</tbody></table></div>}<Pager page={page} pagination={data.pagination} change={setPage}/></section>}{create&&<CreateCase user={user} close={()=>setCreate(false)} saved={item=>{setCreate(false);refresh(v=>v+1);notify('success','Case saved',item.case_title)}}/>}</>
}
export default function CasesPage(){
 const {user}=useAuth(),{caseId}=useParams()
 return <main className="workspace-with-sidebar"><WorkspaceSidebar/><section className="workspace-page cm cases-workspace">{caseId?<CaseDetail key={caseId} id={caseId} user={user}/>:<CaseList user={user}/>}</section></main>
}
