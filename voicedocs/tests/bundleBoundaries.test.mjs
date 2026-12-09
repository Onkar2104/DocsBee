import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8')

test('template library loads the rich editor on demand', () => {
  const page = source('pages/TemplatesPage.jsx')
  assert.match(page, /lazy\(\(\) => import\('\.\.\/features\/templates\/TemplateEditor'\)\)/)
  assert.doesNotMatch(page, /import\s+TemplateEditor\s+from/)
  assert.match(page, /<Suspense[^>]*fallback=/)
})

test('PDF export retains its dynamic import boundary', () => {
  const module = source('features/documents/documentExport.js')
  assert.match(module, /await import\('html2pdf\.js'\)/)
  assert.doesNotMatch(module, /from\s+['"]html2pdf\.js['"]/)
})
