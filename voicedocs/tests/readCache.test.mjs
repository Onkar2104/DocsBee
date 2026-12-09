import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createReadCache} from '../src/lib/readCache.js'
test('cache expires at TTL boundary',()=>{
 let time=0
 const cache=createReadCache({now:()=>time})
 cache.set('a',{value:1},100)
 time=99;assert.deepEqual(cache.get('a'),{value:1})
 time=100;assert.equal(cache.get('a'),undefined)
})
test('cache isolates caller mutations',()=>{
 const cache=createReadCache()
 const value={nested:{a:1}}
 cache.set('a',value,10000)
 value.nested.a=2
 cache.get('a').nested.a=3
 assert.equal(cache.get('a').nested.a,1)
})
test('cache is bounded and clear removes all entries',()=>{
 const cache=createReadCache({maxEntries:2})
 for(const key of ['a','b','c'])cache.set(key,key,10000)
 assert.equal(cache.get('a'),undefined)
 assert.equal(cache.get('b'),'b')
 cache.clear()
 assert.equal(cache.get('b'),undefined)
 assert.equal(cache.get('c'),undefined)
})
test('zero TTL never stores a value',()=>{
 const cache=createReadCache()
 cache.set('a',1,0)
 assert.equal(cache.get('a'),undefined)
})
