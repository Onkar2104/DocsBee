import PaymentNotifications from '../features/payments/PaymentNotifications'
import { useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { AudioLines, BriefcaseBusiness, HardDrive, House, LogOut, UserRound, Trash2, Users, Wallet } from 'lucide-react'
import { useAuth } from '../context/useAuth'
import { fetchUserPreferences } from '../features/current-user/preferencesApi'
import { fetchGoogleDriveStatus, backupPendingFiles } from '../features/recordings/recordingsApi'

import { isOrganizationAdmin } from '../features/current-user/isOrganizationAdmin'
import { can } from '../features/clients/clientsApi'

const links = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/cases', label: 'Cases', icon: BriefcaseBusiness },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/payments', label: 'Payments', icon: Wallet },
  { to: '/employees', label: 'Employees', icon: Users },
  { to: '/audio', label: 'Audio', icon: AudioLines },
  { to: '/drive', label: 'Google Drive', icon: HardDrive },
  { to: '/trash', label: 'Trash', icon: Trash2 },
  { to: '/profile', label: 'Profile & Settings', icon: UserRound },
]

export default function WorkspaceSidebar() {
  const { user, logout } = useAuth()
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.email || 'User'
  const organization = user?.account?.name || 'Workspace'

  useEffect(() => {
    let running = false
    const resumeBackup = async () => {
      if (running || !navigator.onLine) return
      running = true
      try {
        const [preferences, drive] = await Promise.all([fetchUserPreferences(), fetchGoogleDriveStatus()])
        if (preferences.automatic_backup_enabled && drive.connected) {
          await backupPendingFiles()
        }
      } catch {
        // Pending files remain safely stored in VoiceDocs and are retried next time.
      } finally {
        running = false
      }
    }
    void resumeBackup()
    window.addEventListener('online', resumeBackup)
    return () => window.removeEventListener('online', resumeBackup)
  }, [])
  return (
    <aside className="workspace-sidebar">
      <NavLink className="workspace-sidebar-brand" to="/" aria-label="VoiceDocs home">
        <span className="brand-mark brand-mark-small">V</span><span>VoiceDocs</span>
      </NavLink>
      <nav className="workspace-sidebar-nav" aria-label="Main navigation">
        {links.filter(link => (!['/employees','/payments'].includes(link.to) || isOrganizationAdmin(user)) && (link.to !== '/clients' || can(user, 'clients.view') || can(user, 'clients.create'))).map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `workspace-sidebar-link ${isActive ? 'active' : ''}`}>
            <Icon size={18} /><span>{label}</span>
          </NavLink>
        ))}
        {isOrganizationAdmin(user) && <PaymentNotifications key={user.id + ':' + user.account_id}/>}
      </nav>
      <div className="workspace-sidebar-bottom">
        <div className="workspace-user-chip">
          <span className="workspace-user-avatar">{name.charAt(0).toUpperCase()}</span>
          <div className="workspace-user-copy"><strong>{name}</strong><span>{organization}</span></div>
        </div>
        <button className="workspace-logout" type="button" onClick={logout}><LogOut size={16} /> Sign out</button>
      </div>
    </aside>
  )
}
