import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('../src/lib/sessionTransport.js',import.meta.url),'utf8')
const start=source.indexOf('export function tokenClaims(')
const end=source.indexOf('function expiresSoon(',start)
const helpers=new Function(source.slice(start,end).replaceAll('export function','function')+';return {tokenClaims,sameSession}')()
const token=(sub,sid)=>'x.'+Buffer.from(JSON.stringify({sub,sid,exp:9999999999})).toString('base64url')+'.x'
test('refresh never changes account or session silently',()=>{
  assert.equal(helpers.sameSession(token('user-a','a'),token('user-a','a')),true)
  assert.equal(helpers.sameSession(token('user-a','a'),token('user-b','b')),false)
  assert.equal(helpers.sameSession(token('user-a','a'),token('user-a','b')),false)
  assert.equal(helpers.sameSession('bad',token('user-a','a')),false)
})
test('managed cookie transport contains no localStorage credential writes',()=>{
  assert.ok(source.includes('withCredentials:true'))
  assert.ok(source.includes("baseURL:'/identity-api/auth/session'"))
  assert.ok(!source.includes('localStorage'))
  assert.ok(source.includes('navigator.locks'))
  assert.ok(source.includes("['get','head']"))
})
