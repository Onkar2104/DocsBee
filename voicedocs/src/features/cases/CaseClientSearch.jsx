import { useEffect, useState } from 'react'
import { get } from '../clients/clientsApi'
import { Loading, Pager } from '../clients/ClientControls'
import { getApiErrorMessage } from '../../lib/api'

const pageSize=10
function recentIds(){try{return JSON.parse(localStorage.getItem('docsbee_recent_case_clients')||'[]').filter(id=>typeof id==='string').slice(0,5)}catch{return []}}

export default function CaseClientSearch({client,change,disabled,create}) {
 const [query,setQuery]=useState(''),[page,setPage]=useState(1)
 const [result,setResult]=useState(null),[retry,setRetry]=useState(0),[recent,setRecent]=useState([])
 const term=query.trim(),key=JSON.stringify([term,page,retry,client?.id])
 useEffect(()=>{let active=true;const timer=setTimeout(async()=>{try{const data=await get('/clients/',{page,page_size:pageSize,search:term||undefined,archived:'active'});if(active)setResult({key,data})}catch(error){if(active)setResult({key,error:getApiErrorMessage(error)})}},term?300:0);return()=>{active=false;clearTimeout(timer)}},[key,page,term,retry,client?.id])
 useEffect(()=>{let active=true;const ids=recentIds();if(!ids.length)return()=>{active=false};Promise.all(ids.map(id=>get('/clients/'+encodeURIComponent(id)).catch(()=>null))).then(rows=>{if(active)setRecent(rows.filter(Boolean))});return()=>{active=false}},[])
 const current=result?.key===key?result:null
 function select(row){if(change(row)===false)return;const ids=[row.id,...recentIds().filter(id=>id!==row.id)].slice(0,5);try{localStorage.setItem('docsbee_recent_case_clients',JSON.stringify(ids))}catch{/* local storage is optional */}setRecent(old=>[row,...old.filter(item=>item.id!==row.id)].slice(0,5))}
 return <section className={'case-client-search'+(!client&&result?.error?' has-error':'')} aria-label="Client selection">
  <div className="v3-client-toolbar"><label className="v3-client-query">Search clients<input id="case-client-search" type="search" disabled={disabled} value={query} placeholder="Name, email or contact number" onChange={event=>{setQuery(event.target.value);setPage(1)}}/></label>{create&&<button type="button" className="case-secondary" disabled={disabled} onClick={create}>+ Create New Client</button>}</div>
  {client&&<div className="v3-selected-client" aria-live="polite"><strong>Selected client: {client.first_name} {client.last_name}</strong><span>{client.email||'No email'} · {client.phone_number}</span><button type="button" disabled={disabled} onClick={()=>change(null)}>Change</button></div>}
  {recent.length>0&&<div className="v3-recent-clients"><strong>Recently used</strong>{recent.slice(0,5).map(row=><button type="button" key={row.id} aria-pressed={client?.id===row.id} disabled={disabled} onClick={()=>select(row)}>{row.first_name} {row.last_name}<small>{row.phone_number}</small></button>)}</div>}
  <div className="v3-client-results" aria-label={term?'Matching clients':'All accessible clients'} aria-live="polite">{!current?<Loading/>:current.error?<div role="alert"><p>Clients could not be loaded: {current.error}</p><button type="button" onClick={()=>setRetry(value=>value+1)}>Retry</button></div>:current.data.items.length?current.data.items.map(row=><button type="button" key={row.id} disabled={disabled} aria-pressed={client?.id===row.id} className={'v3-client-row'+(client?.id===row.id?' is-selected':'')} onClick={()=>select(row)}><span><strong>{row.first_name} {row.last_name}</strong><small>{row.email||'No email'} · {row.phone_number}</small></span><span aria-hidden="true">{client?.id===row.id?'✓':'Select'}</span></button>):<p>{term?'No clients match this search.':'No accessible clients found.'}</p>}</div>
  {current&&!current.error&&current.data.items.length>0&&<Pager page={page} pagination={current.data.pagination} change={setPage}/>}
 </section>
}
