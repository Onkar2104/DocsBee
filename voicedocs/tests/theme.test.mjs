import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { normalizeTheme, normalizePaper, resolveTheme, resolvePaper, THEME_KEY, PAPER_KEY } from '../src/theme/themePreferences.js'

test('light is the default for missing or invalid preferences',()=>{
  for(const value of [null,undefined,'','invalid','DARK'])assert.equal(normalizeTheme(value),'light')
  assert.equal(normalizePaper('invalid'),'light')
})
test('explicit light and dark override the device',()=>{
  for(const device of [true,false]){
    assert.equal(resolveTheme('light',device),'light')
    assert.equal(resolveTheme('dark',device),'dark')
  }
})
test('System mode tracks the device preference',()=>{
  assert.equal(resolveTheme('system',true),'dark')
  assert.equal(resolveTheme('system',false),'light')
})
test('paper stays white unless dark workspace and dark paper are both selected',()=>{
  for(const paper of ['light','dark',null]){
    assert.equal(resolvePaper(paper,'light'),'light')
    assert.equal(resolvePaper(paper,'dark'),paper==='dark'?'dark':'light')
  }
})
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const bootstrap=html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
test('startup script and provider agree for every theme and paper combination',()=>{
  assert.ok(bootstrap)
  for(const preference of [null,'light','dark','system','invalid']){
    for(const paper of [null,'light','dark','invalid']){
      for(const device of [true,false]){
        const root={dataset:{},style:{}},meta={}
        runInNewContext(bootstrap,{
          localStorage:{getItem:key=>key===THEME_KEY?preference:key===PAPER_KEY?paper:null},
          matchMedia:()=>({matches:device}),
          document:{documentElement:root,querySelector:()=>meta},
        })
        const theme=resolveTheme(preference,device)
        assert.equal(root.dataset.theme,theme)
        assert.equal(root.dataset.paper,resolvePaper(paper,theme))
        assert.equal(root.style.colorScheme,theme)
        assert.equal(meta.content,theme==='dark'?'#0f172a':'#f5f7fb')
      }
    }
  }
})
test('startup works when local storage is blocked',()=>{
  const root={dataset:{},style:{}}
  runInNewContext(bootstrap,{
    localStorage:{getItem(){throw new Error('blocked')}},
    matchMedia:()=>({matches:true}),
    document:{documentElement:root,querySelector:()=>({})}
  })
  assert.equal(root.dataset.theme,'light')
  assert.equal(root.dataset.paper,'light')
})
const css=readFileSync(new URL('../src/theme/theme.css',import.meta.url),'utf8')
function token(name){const value=css.match(new RegExp('--db-'+name+':(#[0-9a-f]{6})','i'))?.[1];assert.ok(value,name);return value}
function luminance(hex){const values=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return values[0]*.2126+values[1]*.7152+values[2]*.0722}
function contrast(a,b){const [lo,hi]=[luminance(a),luminance(b)].sort((x,y)=>x-y);return (hi+.05)/(lo+.05)}
test('core dark palette meets 4.5:1 text contrast',()=>{
  for(const [foreground,background] of [['ink','bg'],['ink','surface'],['muted','raised'],['subtle','surface'],['accent','blue-soft'],['green','green-soft'],['red','red-soft'],['gold','gold-soft'],['purple','purple-soft']]){
    assert.ok(contrast(token(foreground),token(background))>=4.5,foreground+' on '+background)
  }
  assert.ok(contrast('#ffffff',token('primary'))>=4.5,'white primary button text')
})
test('white paper isolation and editor-only dark paper rule exist',()=>{
  assert.ok(css.includes('[data-paper="light"] .rich-text-content'))
  assert.ok(css.includes('[data-paper="dark"] .rich-text-editor:not(.de-rich-editor)'))
  assert.ok(css.includes('[data-paper="dark"] .de-rich-editor .rich-text-content'))
  assert.ok(css.includes('.payment-email-preview iframe{color-scheme:light;background:#fff}'))
})
