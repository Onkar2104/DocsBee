import { useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { AudioLines, Files, BriefcaseBusiness, HardDrive, House, LogOut, UserRound, Trash2, Users, Wallet } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { fetchUserPreferences } from '../features/current-user/preferencesApi'
import { fetchGoogleDriveStatus, backupPendingFiles } from '../features/recordings/recordingsApi'

import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import { can } from '../features/clients/clientsApi'

const links = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/cases', label: 'Cases', icon: BriefcaseBusiness },
  { to: '/templates', label: 'Templates', icon: Files },
  { to: '/payments', label: 'Payments', icon: Wallet },
  { to: '/employees', label: 'Users', icon: Users },
  { to: '/audio', label: 'Audio', icon: AudioLines },
  { to: '/drive', label: 'Google Drive', icon: HardDrive },
  { to: '/trash', label: 'Trash', icon: Trash2 },
  { to: '/profile', label: 'Profile & Settings', icon: UserRound },
]

export default function WorkspaceSidebar({ dashboard = false }) {
  const { user, logout } = useAuth()
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.email || 'User'
  const organization = user?.account?.name || 'Workspace'

  useEffect(() => {
    let running = false
    let disposed = false
    const resumeBackup = async () => {
      if (disposed || running || !user?.id || !navigator.onLine || document.visibilityState !== 'visible') return
      running = true
      try {
        const [preferences, drive] = await Promise.all([fetchUserPreferences(), fetchGoogleDriveStatus()])
        if (!disposed && preferences.automatic_backup_enabled && drive.connected) {
          await backupPendingFiles()
        }
      } catch {
        // Keep fallback content for the next eligible retry.
      } finally {
        running = false
      }
    }
    void resumeBackup()
    const timer = window.setInterval(resumeBackup, 5 * 60 * 1000)
    window.addEventListener('online', resumeBackup)
    window.addEventListener('voicedocs:preferences-updated', resumeBackup)
    window.addEventListener('voicedocs:drive-connected', resumeBackup)
    document.addEventListener('visibilitychange', resumeBackup)
    return () => {
      disposed = true
      window.clearInterval(timer)
      window.removeEventListener('online', resumeBackup)
      window.removeEventListener('voicedocs:preferences-updated', resumeBackup)
      window.removeEventListener('voicedocs:drive-connected', resumeBackup)
      document.removeEventListener('visibilitychange', resumeBackup)
    }
  }, [user?.id])
  const allowed = links.filter(link => (link.to !== '/templates' || can(user, 'cases.view')) && (!['/employees','/payments'].includes(link.to) || isOrganizationAdmin(user)) && (link.to !== '/clients' || can(user, 'clients.view') || can(user, 'clients.create')))
  const groups = [
    ['WORKSPACE', ['/', '/clients', '/cases', '/templates', '/payments']],
    ['FILES & STORAGE', ['/audio', '/drive', '/trash']],
    ['MANAGEMENT', ['/employees', '/profile']],
  ]
  const visibleLinks = dashboard ? groups.flatMap(([group, paths]) => allowed.filter(link=>paths.includes(link.to)).map((link,index)=>({...link,group:index===0?group:null}))) : allowed
  return (
    <aside className="workspace-sidebar">
      <NavLink className="workspace-sidebar-brand" to="/" aria-label="DocsBee home">
        <span className="brand-mark brand-mark-small docsbee-brand"><img src="/docsbee-logo.png" alt="" width="34" height="34"/></span><span>DocsBee</span>
      </NavLink>
      <nav className="workspace-sidebar-nav" aria-label="Main navigation">
        {visibleLinks.map(({to,label,icon:Icon,end,group})=>(
          <NavItem key={to} to={to} label={label} Icon={Icon} end={end} group={group} dashboard={dashboard}/>
        ))}
      </nav>
      <div className="workspace-sidebar-bottom">
        <div className="workspace-user-chip">
          <span className="workspace-user-avatar">{name.charAt(0).toUpperCase()}</span>
          <div className="workspace-user-copy"><strong>{name}</strong><span>{organization}</span></div>
        </div>
        <button className="workspace-logout" type="button" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={16} /> <span>Sign out</span></button>
      </div>
    </aside>
  )
}

function NavItem({to,label,Icon,end,group,dashboard}) {
  return <>{group&&<div className="vd-nav-heading" aria-hidden="true">{group}</div>}<NavLink to={to} end={end} aria-label={label} title={label} className={({isActive})=>`workspace-sidebar-link ${isActive?'active':''}`}><Icon size={18}/><span>{dashboard&&label==='Profile & Settings'?'Settings':label}</span></NavLink></>
}
