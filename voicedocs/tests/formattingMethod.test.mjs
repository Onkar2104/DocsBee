import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')

test('document and template formatting start each action with Quick Format', async () => {
  const document = await read('../src/pages/DocumentPage.jsx')
  const templates = await read('../src/features/templates/TemplateEditor.jsx')
  assert.match(document, /useState\('quick'\)/)
  assert.match(document, /setFormattingMethod\('quick'\)/)
  assert.match(templates, /useState\('quick'\)/)
  assert.match(templates, /setFormattingMethod\('quick'\)/)
})

test('AI Format availability follows organization authorization without a selector consent checkbox', async () => {
  const selector = await read('../src/components/FormattingMethodSelector.jsx')
  assert.match(selector, /value="quick" checked=\{value==='quick'\}/)
  assert.match(selector, /value="ai" checked=\{value==='ai'\} disabled=\{!aiEnabled\}/)
  assert.doesNotMatch(selector, /Allow Google Gemini to process document and template content for this organization/)
  assert.match(selector, /AI Format is disabled because this organization has not enabled external AI processing/)
})
