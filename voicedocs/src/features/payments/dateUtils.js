export function parseDisplayDate(value){
 const match=/^(\d{2})-(\d{2})-(\d{4})$/.exec(String(value||'').trim())
 if(!match)return ''
 const day=Number(match[1]),month=Number(match[2]),year=Number(match[3])
 const date=new Date(Date.UTC(year,month-1,day))
 if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return ''
 return `${String(year).padStart(4,'0')}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`
}
export function formatIsoDate(value){
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''))
 return match?`${match[3]}-${match[2]}-${match[1]}`:''
}
