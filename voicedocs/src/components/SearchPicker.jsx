import { useState } from 'react'
import { useMore } from '../features/clients/useMore'
import './searchPicker.css'

export default function SearchPicker({path,value,change,label,title,disabled,required=false,triggerProps}){
 const [search,setSearch]=useState(''),[open,setOpen]=useState(false),[chosen,setChosen]=useState(null)
 const data=useMore(path,0,'active',search)
 const selected=data.items.find(r=>r.id===value)||(chosen?.id===value?chosen:null)
 function choose(row){setChosen(row);change(row?.id||null,row);setOpen(false)}
 return <div className="search-picker"><span className="search-picker-label">{label}</span><button type="button" className="search-picker-trigger" {...triggerProps} disabled={disabled} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{selected?title(selected):value?'Current selection':'Select '+label.replace(' *','').toLowerCase()} <span>⌄</span></button>{open&&!disabled&&<div className="search-picker-menu"><input aria-label={'Search '+label} placeholder={'Search '+label.replace(' *','').toLowerCase()} value={search} onChange={e=>setSearch(e.target.value)}/><div className="search-picker-results" onScroll={e=>{const el=e.currentTarget;if(el.scrollHeight-el.scrollTop-el.clientHeight<40&&data.hasNext&&!data.loading)data.load()}}>{!required&&<button type="button" onClick={()=>choose(null)}>None</button>}{data.items.map(r=><button type="button" key={r.id} aria-pressed={r.id===value} onClick={()=>choose(r)}>{title(r)}</button>)}{data.loading&&<small role="status">Loading…</small>}{!data.loading&&!data.items.length&&!data.error&&<small>No results</small>}{data.error&&<button type="button" onClick={data.retry}>Retry loading</button>}{data.hasNext&&!data.loading&&<button type="button" className="search-picker-more" onClick={data.load}>Show more results</button>}</div></div>}</div>
}
