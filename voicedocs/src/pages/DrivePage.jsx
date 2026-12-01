import { AudioLines, FileText, ShieldCheck, ArrowUpRight, AlertTriangle } from 'lucide-react'
import { Link } from 'react-router-dom'
import GoogleDrivePanel from '../components/GoogleDrivePanel'
import ClientsWorkspace from '../features/clients/ClientsWorkspace'
import './storageRedesign.css'

export default function DrivePage(){
  return <ClientsWorkspace title="Google Drive" contentClassName="fs-workspace">
    <header className="fs-heading"><div><h1>Google Drive</h1><p>Manage your connection and secure file backups.</p></div></header>
    <GoogleDrivePanel modern/>
    <h2 className="fs-library-title">File libraries</h2>
    <div className="fs-library-grid">
      <article className="fs-panel fs-library-card"><span className="fs-symbol"><FileText size={21}/></span><h3>Documents</h3><p>Open and manage your VoiceDocs documents and Word document backups.</p><Link to="/documents">Open documents <ArrowUpRight size={15}/></Link><small><ShieldCheck size={14}/> DOCX backup supported</small></article>
      <article className="fs-panel fs-library-card"><span className="fs-symbol"><AudioLines size={21}/></span><h3>Audio files</h3><p>Browse, play, download and manage audio recordings and transcripts.</p><Link to="/audio">Open audio library <ArrowUpRight size={15}/></Link></article>
    </div>
    <div className="fs-note fs-warning-note"><AlertTriangle size={19}/><div><strong>15-day fallback storage retention</strong><p>Unbacked temporary content is subject to the existing retention policy. Back up pending files before expiry. Disconnecting Drive does not delete files already backed up.</p></div></div>
  </ClientsWorkspace>
}
