export default function DocumentContentTabs({ activeTab, onChange, originalLabel = 'Original Transcript', disabled = false }) {
  return (
    <div className="document-content-tabs" role="tablist" aria-label="Document content">
      <button type="button" disabled={disabled} role="tab" aria-selected={activeTab === 'original'} className={activeTab === 'original' ? 'active' : ''} onClick={() => onChange('original')}>{originalLabel}</button>
      <button type="button" disabled={disabled} role="tab" aria-selected={activeTab === 'formatted'} className={activeTab === 'formatted' ? 'active' : ''} onClick={() => onChange('formatted')}>Formatted Version</button>
    </div>
  )
}
