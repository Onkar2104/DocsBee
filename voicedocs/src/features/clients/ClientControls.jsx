import { LoaderCircle } from 'lucide-react'

export function Loading() { return <p role="status" className="cm-loading"><LoaderCircle size={18} /> Loading…</p> }
export function Pager({ page, pagination, change, profileLayout=false, recordCount, disabled=false }) {
  if(profileLayout){
    const size=pagination.page_size||10, total=pagination.total_records
    const first=recordCount>0?(page-1)*size+1:0
    const last=recordCount>0?first+recordCount-1:0
    return <footer className="vp-pagination"><span>{recordCount>0?'Showing '+first+'–'+last+(total!=null?' of '+total:'')+' records':'0 records'}</span><div className="cm-pager" aria-label="Pagination"><button type="button" disabled={disabled||page<=1} onClick={()=>change(page-1)}>Previous</button><span>Page {page} of {Math.max(1,pagination.total_pages||1)}</span><button type="button" disabled={disabled||!pagination.has_next} onClick={()=>change(page+1)}>Next</button></div></footer>
  }
  return <div className="cm-pager"><button type="button" disabled={page <= 1} onClick={() => change(page - 1)}>Previous</button><span>Page {page} of {Math.max(1, pagination.total_pages || 1)}</span><button type="button" disabled={!pagination.has_next} onClick={() => change(page + 1)}>Next</button></div>
}
export function Filters({ search, setSearch, archived, setArchived }) {
  return <div className="cm-row"><input aria-label="Search" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} /><select aria-label="Archive filter" value={archived} onChange={e => setArchived(e.target.value)}><option value="active">Not archived</option><option value="archived">Archived</option><option value="all">All</option></select></div>
}
export { RecordForm } from '../../components/forms/RecordForm'
