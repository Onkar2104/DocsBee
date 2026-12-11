import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(new URL(path, import.meta.url), 'utf8')

test('local field review includes manual configuration and explicit no-field confirmation', async () => {
  const review = await read('../src/features/cases/LocalFieldReview.jsx')
  assert.match(review, /Local Detection/)
  assert.match(review, /AI Detection/)
  assert.match(review, /Add field/)
  assert.match(review, /Insertion location/)
  assert.match(review, /Confirm no fillable fields/)
  assert.match(review, /Remove suggestion/)
  assert.match(review, /confirmSupportingTemplateFields/)
})

test('case creation and supporting document actions wait for reviewed local fields', async () => {
  const wizard = await read('../src/features/cases/CaseCreationForm.jsx')
  const supporting = await read('../src/features/cases/CaseDocumentCreator.jsx')
  assert.match(wizard, /Review and confirm this template’s fields before creating the case/)
  assert.match(wizard, /LocalFieldReview/)
  assert.match(supporting, /prepared\.data\?\.requires_review/)
  assert.match(supporting, /LocalFieldReview/)
})

test('custom template editor uses local review and keeps detection separate from formatting', async () => {
  const editor = await read('../src/features/templates/TemplateEditor.jsx')
  const api = await read('../src/features/templates/templatesApi.js')
  assert.match(editor, /detectWorkspaceFields\(template\.id/)
  assert.match(editor, /confirmWorkspaceFields\(template\.id/)
  assert.match(editor, /field_schema:fieldSchema/)
  assert.match(editor, /showMethodSelector=\{false\}/)
  assert.match(editor, /activeVariant!=='original'/)
  assert.match(editor, /useState\('quick'\)/)
  assert.match(api, /workspace\/field-detection/)
  assert.match(api, /workspace\/field-confirmation/)
})
