import { useEffect, useState } from 'react'
import { get } from '../clients/clientsApi'
import { Loading, Pager } from '../clients/ClientControls'
import { getApiErrorMessage } from '../../lib/api'

const pageSize=10

export default function CaseClientSearch({client, change, disabled, create}) {
  const [query,setQuery]=useState('')
  const [page,setPage]=useState(1)
  const [recentIds,setRecentIds]=useState([])
  function selectClient(row){if(change(row)!==false)setRecentIds(old=>[row.id,...old.filter(id=>id!==row.id)].slice(0,5))}
  const [result,setResult]=useState({query:null,items:[],error:''})
  const term=query.trim()
  useEffect(()=>{
    if(client) return
    let active=true
    const timer=setTimeout(async()=>{
      try {
        const data=await get('/clients/',{page,page_size:pageSize,search:term||undefined,archived:'active'})
        if(active)setResult({query:term,page,items:data.items,pagination:data.pagination,error:''})
      } catch(e) {
        if(active)setResult({query:term,page,items:[],error:getApiErrorMessage(e)})
      }
    },300)
    return ()=>{active=false;clearTimeout(timer)}
  },[term,client,page])
  return <div className="case-client-search">
    <label htmlFor="case-client-search">Client *</label>
    <div style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center'}}>
      <input id="case-client-search" style={{flex:'1 1 200px',minWidth:0}} disabled={disabled} value={query} placeholder="Search by name, phone or email..." onChange={e=>{setResult({query:null,items:[],error:''});setQuery(e.target.value);setPage(1);if(client)change(null)}}/>
      {create&&<button type="button" className="case-secondary" disabled={disabled} onClick={create}>+ New Client</button>}
    </div>
    {!client&&result.query===term&&result.page===page&&!result.error&&recentIds.some(id=>result.items.some(row=>row.id===id))&&<section className="cm-panel"><strong>Recently used</strong>{recentIds.map(id=>result.items.find(row=>row.id===id)).filter(Boolean).map(row=><button type="button" key={row.id} disabled={disabled} onClick={()=>selectClient(row)}>{row.first_name} {row.last_name}</button>)}</section>}
    {client?<div className="cm-panel"><strong>{client.first_name} {client.last_name}</strong><p>{client.phone_number} {client.email}</p><button type="button" disabled={disabled} onClick={()=>{setQuery('');setPage(1);change(null)}}>Change client</button></div>:<div className="cm-panel" aria-live="polite">{result.query!==term||result.page!==page?<Loading/>:result.error?<p role="alert">{result.error}</p>:result.items.length?result.items.map(row=><button type="button" key={row.id} disabled={disabled} className="case-lawyer-row" style={{width:'100%',textAlign:'left'}} onClick={()=>{setQuery('');setPage(1);selectClient(row)}}><span className="case-lawyer-name"><strong>{row.first_name} {row.last_name}</strong><small>{row.phone_number} · {row.email||'No email'}</small></span></button>):<p>{term?'No matching clients found.':'No accessible clients found.'}</p>}</div>}
    {!client&&result.query===term&&result.page===page&&!result.error&&result.pagination&&<Pager page={page} pagination={result.pagination} change={setPage}/>}
  </div>
}
