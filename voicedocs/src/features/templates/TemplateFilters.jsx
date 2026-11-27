import { useEffect, useState } from 'react'
import { fetchLegalDocumentCatalog } from '../documents/documentsApi'

export const emptyFilters = { search: '', legal_category: '', case_type: '', template_kind: '', language_code: '' }

export default function TemplateFilters({ filters, change, disabled }) {
  const [catalog, setCatalog] = useState([])
  const [catalogError, setCatalogError] = useState(false)
  useEffect(() => {
    let active = true
    fetchLegalDocumentCatalog().then(data => { if (active) setCatalog(data.categories || []) })
      .catch(() => { if (active) setCatalogError(true) })
    return () => { active = false }
  }, [])
  const types = catalog.find(c => c.id === filters.legal_category)?.document_types || []
  const set = (key, value) => change({ ...filters, [key]: value,
    ...(key === 'legal_category' ? { case_type: '' } : {}) })
  return <fieldset className="template-filters" disabled={disabled}>
    <legend>Find templates</legend>
    <label>Search<input type="search" maxLength={255} placeholder="Search by template name"
      value={filters.search} onChange={e => set('search', e.target.value)} /></label>
    <label>Legal category<select value={filters.legal_category} onChange={e => set('legal_category', e.target.value)}>
      <option value="">All categories</option>{catalog.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
    </select></label>
    <label>Case type<select disabled={!filters.legal_category} value={filters.case_type} onChange={e => set('case_type', e.target.value)}>
      <option value="">All case types</option>{types.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
    </select></label>
    <label>Template type<select value={filters.template_kind} onChange={e => set('template_kind', e.target.value)}>
      <option value="">All types</option><option value="primary">Primary</option><option value="supporting">Supporting</option>
    </select></label>
    <label>Language code<input maxLength={35} placeholder="All languages (e.g. en, mr, hi)"
      value={filters.language_code} onChange={e => set('language_code', e.target.value)} /></label>
    <button type="button" onClick={() => change({ ...emptyFilters })}>Clear filters</button>
    {catalogError && <small role="status">Legal categories unavailable. Other filters still work.</small>}
    <small>Language filters match approved versions using their exact language code.</small>
  </fieldset>
}
