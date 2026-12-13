import { Save, Sparkles, ScanText } from 'lucide-react'

export default function WorkspaceActionButton({ action, label, title = label, disabled = false, onClick, form, type = 'button' }) {
  const Icon = action === 'format' ? Sparkles : action === 'fields' ? ScanText : Save
  return (
    <button className="icon-button" type={type} form={form} onClick={onClick}
      disabled={disabled} title={title} aria-label={label}>
      <Icon size={17} />
    </button>
  )
}
