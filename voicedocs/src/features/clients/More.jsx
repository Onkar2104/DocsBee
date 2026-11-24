export function More({data}){
 return <div className="case-more">{data.error?<><p role="alert">{data.error}</p><button type="button" onClick={data.retry}>Retry</button></>:data.loading?<span role="status">Loading…</span>:data.hasNext?<button type="button" onClick={data.load}>Load more</button>:null}</div>
}
