export function buildReviewRows(data){
 const seen=new Set(),locations=new Set(),rows=[]
 for(const f of [...(data.findings||[]),...(data.unresolved||[])]){
  const location=JSON.stringify([f.node,f.insertion_offset??f.end])
  const identity=JSON.stringify([location,f.field_key,f.remove_start??null,f.remove_end??null])
  if(seen.has(identity))continue
  seen.add(identity)
  const selected=Boolean(f.field_key)&&!locations.has(location)
  if(selected)locations.add(location)
  const i=rows.length+1
  rows.push({...f,selected,key:f.field_key||'details.field_'+i,label:f.label||'Field '+i,required:Boolean(f.required)})
 }
 return rows
}
