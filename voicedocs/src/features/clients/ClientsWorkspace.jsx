import PageBackButton from '../../components/PageBackButton'
import ThemeToggle from '../../components/ThemeToggle'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PanelLeft } from 'lucide-react'
import WorkspaceSidebar from '../../components/WorkspaceSidebar'
import { useAuth } from '../../context/useAuth'
import '../dashboard/home.css'
import './clientsRedesign.css'

function clientInitials(client) {
  return [client?.first_name,client?.last_name].filter(Boolean).map(name => name.trim()[0]?.toUpperCase()).join('') || 'C'
}
export function ClientAvatar({client,large=false}) {
  const key=String(client?.id || client?.first_name || '')
  const tone=Array.from(key).reduce((n,c)=>n+c.charCodeAt(0),0)%4
  return <span aria-hidden="true" className={'vc-avatar vc-tone-'+tone+(large?' vc-avatar-large':'')}>{clientInitials(client)}</span>
}
export default function ClientsWorkspace({children,detail=false,title='Clients',contentClassName=''}) {
  const {user}=useAuth()
  const [collapsed,setCollapsed]=useState(()=>window.matchMedia('(max-width: 680px)').matches)
  const initials=clientInitials(user)==='C'&&!user?.first_name&&!user?.last_name ? (user?.email?.[0]?.toUpperCase()||'U') : clientInitials(user)
  return <main className={`workspace-with-sidebar vd-home vc-workspace ${collapsed?'vd-collapsed':''}`}>
    <WorkspaceSidebar dashboard/>
    <div className="vd-main">
      <header className="vd-topbar">
        <div><button type="button" className="vd-icon-button" aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}><PanelLeft size={19}/></button><PageBackButton/><strong>{title}</strong></div>
        <div><ThemeToggle/><span className="vd-notification-slot" aria-hidden="true"/><Link className="vd-top-avatar" to="/profile" aria-label="Profile and settings">{initials}</Link></div>
      </header>
      <section className={'dashboard-content cm vc-content'+(detail?' client-detail-modern':'')+' '+contentClassName}>{children}</section>
    </div>
  </main>
}
