import { useEffect, useId, useState } from 'react'
import { Search, X, Check, LoaderCircle } from 'lucide-react'
import { useMore } from '../features/clients/useMore'
import { get } from '../features/clients/clientsApi'
import './associationSearch.css'

// Search is opt-in: never fetch an unfiltered list of clients or cases.
export default function AssociationSearch({path,detailPath,label,placeholder,value,change,title,subtitle,disabled}){
  const id=useId()
  const [query,setQuery]=useState('')
  const [debounced,setDebounced]=useState('')
  const [chosen,setChosen]=useState(null)
  const [resolved,setResolved]=useState(null)
  const term=query.trim()
  useEffect(()=>{
    const timer=setTimeout(()=>setDebounced(term),300)
    return()=>clearTimeout(timer)
  },[term])
  const searching=!disabled&&term.length>=2
  const ready=searching&&term===debounced
  const data=useMore(ready?path:null,0,'active',debounced)
  const chosenId=chosen?.id
  useEffect(()=>{
    if(!value||!detailPath||chosenId===value)return
    let active=true
    get(detailPath+'/'+value).then(row=>{if(active)setResolved({id:value,row})}).catch(()=>{if(active)setResolved({id:value,row:null})})
    return()=>{active=false}
  },[detailPath,value,chosenId])
  const selected=chosenId===value?chosen:resolved?.id===value?resolved.row:null
  function select(row){
    setChosen(row);setQuery('');setDebounced('')
    change(row?.id||null,row)
  }
  return <div className="association-search">
    <label htmlFor={id}>{label}</label>
    <div className="association-search-input"><Search size={16}/><input id={id} type="search" autoComplete="off" maxLength={255} placeholder={placeholder} value={query} disabled={disabled} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}/>{query&&<button type="button" aria-label={'Clear '+label.toLowerCase()+' search'} disabled={disabled} onClick={()=>setQuery('')}><X size={15}/></button>}</div>
    {value&&<div className="association-selection"><Check size={15}/><div><strong>{selected?title(selected):'Current '+label.toLowerCase()}</strong>{selected&&subtitle(selected)&&<small>{subtitle(selected)}</small>}</div><button type="button" aria-label={'Remove selected '+label.toLowerCase()} title={'Remove '+label.toLowerCase()} disabled={disabled} onClick={()=>select(null)}><X size={15}/></button></div>}
    {searching&&<div className="association-results" aria-live="polite" aria-label={label+' search results'}>
      {(!ready||data.loading)&&<div className="association-search-status"><LoaderCircle className="app-loading-spinner" size={15}/> Searching…</div>}
      {ready&&data.items.map(row=><button type="button" key={row.id} disabled={disabled} className="association-result" aria-pressed={row.id===value} onClick={()=>select(row)}><div><strong>{title(row)}</strong>{subtitle(row)&&<small>{subtitle(row)}</small>}</div>{row.id===value&&<Check size={15}/>}</button>)}
      {ready&&!data.loading&&!data.error&&!data.items.length&&<p className="association-search-status">No matching {label.toLowerCase()}s found.</p>}
      {ready&&data.error&&<div className="association-search-status" role="alert">{data.error}<button type="button" disabled={disabled} onClick={data.retry}>Retry</button></div>}
      {ready&&data.hasNext&&!data.loading&&<button className="association-more" type="button" disabled={disabled} onClick={data.load}>Show more results</button>}
    </div>}
  </div>
}
