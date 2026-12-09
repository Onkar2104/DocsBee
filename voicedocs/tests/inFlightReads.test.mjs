import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createReadCoalescer} from '../src/lib/inFlightReads.js'
test('identical pending reads share a request, completed reads do not',async()=>{
 const read=createReadCoalescer();let calls=0
 const load=()=>++calls
 const a=read('session-a:page-1',load),b=read('session-a:page-1',load)
 assert.equal(a,b);assert.equal(await a,1)
 assert.equal(await read('session-a:page-1',load),2)
})
test('different scopes and filters never share a request',async()=>{
 const read=createReadCoalescer();let calls=0
 const load=()=>++calls
 assert.deepEqual(await Promise.all([read('a:1',load),read('b:1',load),read('a:2',load)]),[1,2,3])
})
test('failed reads can be retried',async()=>{
 const read=createReadCoalescer()
 await assert.rejects(read('a',()=>{throw Error('failed')}))
 assert.equal(await read('a',()=>42),42)
})

test('reads after a write boundary do not join earlier reads',async()=>{
 const read=createReadCoalescer()
 let finish
 const before=read(JSON.stringify(['session',0,'/clients/',{page:1}]),()=>new Promise(resolve=>{finish=resolve}))
 const after=read(JSON.stringify(['session',1,'/clients/',{page:1}]),()=> 'new')
 assert.equal(await after,'new')
 finish('old')
 assert.equal(await before,'old')
})
