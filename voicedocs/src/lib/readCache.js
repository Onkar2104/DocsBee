// Bounded, memory-only cache for explicitly approved low-risk reads.
export function createReadCache({now=Date.now,maxEntries=64}={}){
 const entries=new Map()
 return {
  get(key){
   const entry=entries.get(key)
   if(!entry)return undefined
   if(entry.expires<=now()){entries.delete(key);return undefined}
   return structuredClone(entry.value)
  },
  set(key,value,ttl){
   if(ttl<=0)return
   entries.delete(key)
   entries.set(key,{value:structuredClone(value),expires:now()+ttl})
   while(entries.size>maxEntries)entries.delete(entries.keys().next().value)
  },
  clear(){entries.clear()}
 }
}
