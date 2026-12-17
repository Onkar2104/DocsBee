import { useEffect, useId, useRef } from 'react'
import { FileText, FileMinus, ChevronDown, Check, Search, X } from 'lucide-react'
import { Loading } from '../clients/ClientControls'

export default function CaseTemplateDropdown({selection,open,onOpen,search,onSearch,scope,onScope,page,onPage,rows,onRetry,onChoose,onRemove,picking,disabled}) {
  const root=useRef(null), trigger=useRef(null), searchInput=useRef(null)
  const panelId=useId()
  const selectedId=selection?.template?.id

  useEffect(()=>{
    if(!open)return
    searchInput.current?.focus()
    function outside(event){if(!root.current?.contains(event.target))onOpen(false)}
    function escape(event){if(event.key==='Escape'){event.preventDefault();onOpen(false);trigger.current?.focus()}}
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',escape)
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
  },[open,onOpen])

  function select(row){trigger.current?.focus();if(row.id===selectedId)onOpen(false);else onChoose(row)}
  function remove(){onRemove();trigger.current?.focus()}
  return <div className="case-template-dropdown" ref={root}>
    <span className="case-template-label">Case template</span>
    <button type="button" ref={trigger} className="case-template-trigger" aria-label="Case template" aria-expanded={open} aria-controls={panelId} disabled={disabled} onClick={()=>onOpen(!open)}>
      <FileText size={19} aria-hidden="true"/>
      <span className="case-template-trigger-text">{selection?<>{selection.template.name}<small>Version {selection.version.version_number} · {selection.template.template_scope==='system'?'System template':'Custom template'}</small></>:'Select a case template'}</span>
      <ChevronDown size={18} className={open?'is-open':undefined} aria-hidden="true"/>
    </button>
    {open&&<div className="case-template-menu" id={panelId} role="group" aria-label="Choose case template" aria-busy={Boolean(picking||!rows)}>
      <label className="case-template-search"><Search size={17} aria-hidden="true"/><input ref={searchInput} type="search" aria-label="Search matching templates" placeholder="Search matching templates…" value={search} disabled={picking} onKeyDown={event=>{if(event.key==='Enter')event.preventDefault()}} onChange={event=>onSearch(event.target.value)}/></label>
      <div className="case-template-filters" role="group" aria-label="Template source">{[['','All'],['system','System'],['custom','Custom']].map(([value,label])=><button type="button" key={label} aria-pressed={scope===value} disabled={picking} onClick={()=>onScope(value)}>{label}</button>)}</div>
      <div className="case-template-options">
        <button type="button" className="case-template-option" aria-pressed={!selection} onClick={remove}><FileMinus size={19} aria-hidden="true"/><span>Continue without a template</span>{!selection&&<Check size={18} aria-hidden="true"/>}</button>
        {picking?<p role="status">Loading selected template…</p>:rows?.error?<div role="alert"><p>{rows.error}</p><button type="button" onClick={onRetry}>Retry</button></div>:!rows?<Loading/>:<>
          {!rows.data.items.length&&<p role="status">No matching templates found.</p>}
          {rows.data.items.map(row=><button type="button" key={row.id} className="case-template-option" aria-pressed={selectedId===row.id} onClick={()=>select(row)}><FileText size={19} aria-hidden="true"/><span><strong>{row.name}</strong><small>{row.template_scope==='system'?'System template':'Custom template'}</small></span>{selectedId===row.id&&<Check size={18} aria-hidden="true"/>}</button>)}
        </>}
      </div>
      {rows?.data&&!picking&&<div className="case-template-pager"><button type="button" disabled={page<=1} onClick={()=>onPage(page-1)}>Previous</button><span>{typeof rows.data.pagination.total_records==='number'?rows.data.pagination.total_records+' matching · ':''}Page {page}</span><button type="button" disabled={!rows.data.pagination.has_next} onClick={()=>onPage(page+1)}>Next</button></div>}
    </div>}
    {selection&&!open&&<div className="case-template-selected"><Check size={17} aria-hidden="true"/><span>Template selected</span><button type="button" disabled={disabled} onClick={remove}><X size={15} aria-hidden="true"/>Remove</button></div>}
  </div>
}
