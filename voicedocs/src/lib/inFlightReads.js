// Share pending reads only. Never retain completed responses.
export function createReadCoalescer(){
 const pending=new Map()
 return function read(key,load){
  if(pending.has(key))return pending.get(key)
  const flight=Promise.resolve().then(load).finally(()=>{
   if(pending.get(key)===flight)pending.delete(key)
  })
  pending.set(key,flight)
  return flight
 }
}
