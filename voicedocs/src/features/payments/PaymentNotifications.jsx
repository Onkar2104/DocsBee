import { Link } from 'react-router-dom'
import { Wallet } from 'lucide-react'
import './notifications.css'
const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(v)
export default function PaymentNotifications({notification, busy, load, page, close}){
 const x=notification
 return <article className={'voicedocs-history-item payment-history-notice '+(x.read_at?'':'notification-unread')}>
 <span className="voicedocs-history-icon"><Wallet size={17}/></span><div><strong>{({overdue:'Overdue payment',today:'Payment due today',upcoming:'Upcoming payment'})[x.payload.stage]||'Payment notification'}</strong><p>{x.payload.title} · {money(x.payload.outstanding)}</p><small>Due {x.payload.due_date}</small>{x.created_at&&<time>{new Date(x.created_at).toLocaleString()}</time>}<div className="payment-notification-tools"><Link to={x.payload.case_id?'/cases/'+x.payload.case_id+'?tab=payments':'/clients/'+x.payload.client_id} onClick={close}>Open {x.payload.case_id?'case':'client'}</Link>{!x.read_at&&<button type="button" disabled={busy} onClick={()=>load(page,false,x.id)}>Mark as read</button>}</div></div></article>
}
