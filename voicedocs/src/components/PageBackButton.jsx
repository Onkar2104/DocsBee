import { ArrowLeft } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import './page-back-button.css'

export default function PageBackButton({ fallback = '/', className = '' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const hasPrevious = Number.isInteger(window.history.state?.idx) && window.history.state.idx > 0
  const disabled = !hasPrevious && location.pathname === fallback
  function goBack() {
    if (!window.dispatchEvent(new Event('docsbee:page-back', { cancelable: true }))) return
    // Auth pages use a safe sign-in destination when opened directly.
    if (hasPrevious) navigate(-1)
    else navigate(fallback, { replace: true })
  }
  return <button type="button" data-page-back className={'db-page-back '+className} aria-label="Back" title="Go back" disabled={disabled} onClick={goBack}><ArrowLeft size={19} aria-hidden="true"/></button>
}
