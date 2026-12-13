import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReviewRows } from './templateFieldReviewUtils.js'

const field={node:0,end:5,field_key:'details.name',label:'Name',field_type:'text'}
test('identical suggestions are deduplicated',()=>{
 assert.equal(buildReviewRows({findings:[field,{...field}]}).length,1)
})
test('competing suggestions at one location require selection',()=>{
 const rows=buildReviewRows({findings:[field,{...field,field_key:'details.other'}]})
 assert.deepEqual(rows.map(r=>r.selected),[true,false])
})
test('same field at separate locations is retained',()=>{
 assert.deepEqual(buildReviewRows({findings:[field,{...field,node:1}]}).map(r=>r.selected),[true,true])
})
test('unidentified fields require explicit selection',()=>{
 const [row]=buildReviewRows({unresolved:[{node:0,end:3,field_type:'text'}]})
 assert.equal(row.selected,false)
 assert.equal(row.key,'details.field_1')
})
test('empty detection returns no fields',()=>{
 assert.deepEqual(buildReviewRows({findings:[],unresolved:[]}),[])
})
