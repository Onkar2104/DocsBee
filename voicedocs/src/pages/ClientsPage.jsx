import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, UserCheck, Archive, Plus, ArrowUpRight, Search, X, LayoutGrid, List, RefreshCw, Ellipsis, Pencil, Phone, Mail } from 'lucide-react'
import ClientsWorkspace, { ClientAvatar } from '../features/clients/ClientsWorkspace'
import { useAuth } from '../context/useAuth'
import { can, post, patch, notify } from '../features/clients/clientsApi'
import { Loading, RecordForm } from '../features/clients/ClientControls'
import { useList } from '../features/clients/useList'
import { getApiErrorMessage } from '../lib/api'
import './clients.css'
import { clientFields } from '../features/clients/clientFields'

const filters=[['active','Active clients'],['archived','Archived'],['all','All clients']]
const fullName=c=>[c.first_name,c.last_name].filter(Boolean).join(' ') || 'Unnamed client'

function ClientActions({client,user,busy,onEdit,onArchive}) {
  const [open,setOpen]=useState(false)
  const menu=useRef(null), trigger=useRef(null)
  useEffect(()=>{
    if(!open)return
    const outside=e=>{if(!menu.current?.contains(e.target))setOpen(false)}
    const escape=e=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}}
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',escape)
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
  },[open])
  return <div className="vc-menu" ref={menu}>
    <button className="vc-icon-button" type="button" ref={trigger} aria-label={'Actions for '+fullName(client)} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Ellipsis size={19}/></button>
    {open&&<div className="vc-menu-popup">
      <Link to={'/clients/'+client.id} onClick={()=>setOpen(false)}><ArrowUpRight size={16}/> View profile</Link>
      {can(user,'clients.update')&&!client.is_archived&&<button type="button" onClick={()=>{setOpen(false);onEdit(client)}}><Pencil size={15}/> Edit client</button>}
      {can(user,'clients.archive')&&<button type="button" disabled={busy} onClick={()=>{setOpen(false);onArchive(client)}}><Archive size={15}/> {client.is_archived?'Restore client':'Archive client'}</button>}
    </div>}
  </div>
}
function Status({client}) {
  return <span className={'vc-status'+(client.is_archived?' vc-archived':'')}>{client.is_archived?'Archived':'Active'}</span>
}
function Contact({client}) {
  return <div className="vc-contact"><span><Phone size={13}/>{client.phone_number||'—'}</span><span><Mail size={13}/>{client.email||'No email provided'}</span></div>
}
function ClientRow({client,user,busy,onEdit,onArchive}) {
  return <article className="vc-client-record">
    <div className="vc-identity"><ClientAvatar client={client}/><div><Link className="vc-name" to={'/clients/'+client.id}>{fullName(client)}</Link><small>Client record</small></div></div>
    <Contact client={client}/>
    <Status client={client}/>
    <ClientActions client={client} user={user} busy={busy} onEdit={onEdit} onArchive={onArchive}/>
    <Link className="vc-profile-link" to={'/clients/'+client.id}>View profile <ArrowUpRight size={14}/></Link>
  </article>
}
function Stat({label,icon:Icon,data,tone,note,onClick,selected}) {
  const value=data.loading?'…':data.error?'—':data.pagination?.total_records??'—'
  return <button type="button" className="vc-stat" aria-pressed={selected} onClick={onClick}>
    <span className="vc-stat-top"><span className={'vc-stat-icon '+tone}><Icon size={20}/></span><ArrowUpRight size={17}/></span>
    <strong>{value}</strong><b>{label}</b><small>{data.error?'Count unavailable':note}</small>
  </button>
}
export default function ClientsPage() {
  const {user}=useAuth()
  return <ClientDirectory key={JSON.stringify([user?.id,user?.account_id])} user={user}/>
}
function ClientDirectory({user}) {
  const [page,setPage]=useState(1),[search,setSearch]=useState(''),[archived,setArchived]=useState('active'),[revision,refresh]=useState(0),[edit,setEdit]=useState(null),[busy,setBusy]=useState(false)
  const [layout,setLayout]=useState(()=>{try{return localStorage.getItem('voicedocs_client_view')==='grid'?'grid':'list'}catch{return 'list'}})
  const view=can(user,'clients.view'), path=view?'/clients/':null
  const data=useList(path,page,search,archived,revision)
  const allCount=useList(path,1,'','all',revision)
  const activeCount=useList(path,1,'','active',revision)
  const archivedCount=useList(path,1,'','archived',revision)
  const changeFilter=value=>{setArchived(value);setPage(1)}
  const changeSearch=value=>{setSearch(value);setPage(1)}
  function changeLayout(value){setLayout(value);try{localStorage.setItem('voicedocs_client_view',value)}catch{/* storage unavailable */}}
  async function archive(c) {
    if(!can(user,'clients.archive')||busy)return
    if(!window.confirm(c.is_archived?'Restore this client?':'Archive this client? Existing records will be preserved.'))return
    setBusy(true)
    try{
      await post('/clients/'+c.id+'/'+(c.is_archived?'restore':'archive'))
      if(archived!=='all'&&data.items.length===1&&page>1)setPage(p=>p-1)
      refresh(v=>v+1);notify('success','Client updated')
    }catch(e){notify('error','Unable to update client',getApiErrorMessage(e))}
    finally{setBusy(false)}
  }
  const count=data.pagination?.total_records
  return <ClientsWorkspace>
    <header className="vc-heading"><div><h1>Clients</h1><p>Manage your clients and their legal cases.</p></div>{can(user,'clients.create')&&<button type="button" className="primary-button" onClick={()=>setEdit({})}><Plus size={17}/> Add client</button>}</header>
    {view?<><div className="vc-stats">
      <Stat label="Total clients" icon={Users} data={allCount} tone="blue" note="All client records" onClick={()=>changeFilter('all')} selected={archived==='all'}/>
      <Stat label="Active clients" icon={UserCheck} data={activeCount} tone="green" note="Current client records" onClick={()=>changeFilter('active')} selected={archived==='active'}/>
      <Stat label="Archived clients" icon={Archive} data={archivedCount} tone="gray" note="Preserved records" onClick={()=>changeFilter('archived')} selected={archived==='archived'}/>
    </div>
    <section className="vc-directory" aria-label="Client directory">
      <header className="vc-panel-head"><h2>Client directory {!data.loading&&!data.error&&count!=null&&<span className="vc-count">{count}</span>}</h2><div className="vc-tools">
        <div className="vd-view-toggle" role="group" aria-label="Client view"><button type="button" aria-pressed={layout==='grid'} onClick={()=>changeLayout('grid')}><LayoutGrid size={16}/> Grid</button><button type="button" aria-pressed={layout==='list'} onClick={()=>changeLayout('list')}><List size={16}/> List</button></div>
        <button type="button" className="vc-icon-button" aria-label="Refresh clients" title="Refresh clients" onClick={()=>refresh(v=>v+1)}><RefreshCw size={17}/></button>
      </div></header>
      <nav className="vc-tabs" aria-label="Client status">{filters.map(([value,label])=><button type="button" key={value} aria-pressed={archived===value} onClick={()=>changeFilter(value)}>{label}</button>)}</nav>
      <div className="vc-filterbar"><label className="vc-search"><Search size={17}/><input aria-label="Search by name, phone or email" placeholder="Search by name, phone or email..." value={search} onChange={e=>changeSearch(e.target.value)}/>{search&&<button type="button" aria-label="Clear search" onClick={()=>changeSearch('')}><X size={16}/></button>}</label></div>
      {data.loading?<div className="vc-state"><Loading/></div>:data.error?<div className="vc-state" role="alert">{data.error} <button type="button" onClick={()=>refresh(v=>v+1)}>Retry</button></div>:!data.items.length?<div className="vc-state"><Users size={28}/><strong>No clients found</strong><p>{search?'Try a different name, phone or email.':'No clients in this category.'}</p></div>:<>
        {layout==='list'&&<div className="vc-list-head"><span>Client name</span><span>Contact information</span><span>Status</span><span>Actions</span></div>}
        <div className={'vc-records vc-'+layout}>{data.items.map(c=><ClientRow key={c.id} client={c} user={user} busy={busy} onEdit={setEdit} onArchive={archive}/>)}</div>
      </>}
      <footer className="vc-footer"><span>{data.loading?'Loading clients…':data.error?'Unable to load clients':count!=null&&count>0&&data.items.length?'Showing '+((page-1)*10+1)+'–'+((page-1)*10+data.items.length)+' of '+count+' clients':'0 clients'}</span><div className="vc-pagination"><button type="button" disabled={page<=1||data.loading} onClick={()=>setPage(v=>v-1)}>Previous</button><span>Page {page} of {Math.max(1,data.pagination?.total_pages||1)}</span><button type="button" disabled={!data.pagination?.has_next||data.loading} onClick={()=>setPage(v=>v+1)}>Next</button></div></footer>
    </section></>:<p className="vc-state">You do not have permission to view clients.</p>}
    {edit&&<RecordForm clientLayout title={edit.id?'Edit client':'Add new client'} initialPayments={isOrganizationAdmin(user)} fields={clientFields} initial={edit} close={()=>setEdit(null)} submit={async payload=>{if(edit.id){await patch('/clients/'+edit.id,payload)}else{await post('/clients/',payload);setArchived('active');setSearch('');setPage(1)}refresh(v=>v+1);notify('success','Client saved')}}/>}
  </ClientsWorkspace>
}
