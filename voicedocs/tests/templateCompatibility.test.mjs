import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { getSchema } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { transformWithOxc } from 'vite'
import { legalElementAttributes, renderLegalPreviewNode, safeUploadedImageSource } from '../src/components/legalDocumentMarkup.js'
import { legalTableExtensions } from '../src/components/legalTableExtensions.js'
import * as fieldValues from '../src/features/cases/templateFieldValues.js'
import { publishedVersionBadge, templateVersionBadge } from '../src/features/templates/templateVersionBadge.js'

// Load JSX in memory so the Node test suite can exercise the actual React controls.
async function loadComponent(path, name, imports = {}) {
  const source = await readFile(new URL('../src/' + path, import.meta.url), 'utf8')
  const {code} = await transformWithOxc(source.replace(/^import .*$/gm, '').replace(/^export (?:default )?/gm, ''), path, {
    jsx: {runtime: 'classic'},
  })
  return Function('React', ...Object.keys(imports), code + '\nreturn ' + name)(React, ...Object.values(imports))
}

const TemplateFieldInput = await loadComponent('features/cases/TemplateFieldInput.jsx', 'TemplateFieldInput', fieldValues)
const MissingDetailsForm = await loadComponent('features/cases/MissingDetailsForm.jsx', 'MissingDetailsForm', {
  useState: React.useState, useEffect: React.useEffect, useRef: React.useRef, TemplateFieldInput, ...fieldValues,
})
const icon = () => null
const PopulatedFields = await loadComponent('components/LegalWorkspace.jsx', 'PopulatedFields', {
  CheckCircle: icon, Circle: icon, ChevronRight: icon, ...fieldValues,
})
const { isTemplateFieldRequired, templateFieldError, formatTemplateValue } = fieldValues

const controller = {key: 'details.event_reported', label: 'Event reported', field_type: 'boolean', required: true}
const repeater = {
  key: 'details.event_log', label: 'Events', field_type: 'repeater', min_items: 0, max_items: 3,
  required_when: [{field: controller.key, operator: 'equals', value: true}],
  item_fields: [
    {key: 'title', label: 'Title', field_type: 'text', required: true},
    {key: 'date', label: 'Event date', field_type: 'date', date_format: 'DD-MM-YYYY'},
    {key: 'narrative', label: 'Narrative', field_type: 'textarea'},
    {key: 'count', label: 'Count', field_type: 'integer'},
    {key: 'venue', label: 'Venue', field_type: 'select', options: [{value: 'office', label: 'Office'}]},
  ],
}
const fieldsByKey = new Map([controller, repeater].map(field => [field.key, field]))
const rows = [
  {title: 'First event', date: '2024-02-09', narrative: 'Initial account', count: 0, venue: 'office'},
  {title: 'Second event', date: '2024-02-29'},
]

function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!React.isValidElement(node)) return []
  return [node, ...elements(node.props.children)]
}

function fieldNode(value, onChange = () => {}) {
  return TemplateFieldInput({field: repeater, value, onChange, required: true, editable: true})
}

test('schema-driven repeaters show every nested control and multiple saved rows', () => {
  const html = renderToStaticMarkup(fieldNode(rows))
  assert.match(html, /Events #1/)
  assert.match(html, /Events #2/)
  assert.match(html, /Title \*.*value="First event"/)
  assert.match(html, /type="date" value="2024-02-09".*09-02-2024/)
  assert.match(html, /<textarea[^>]*>Initial account<\/textarea>/)
  assert.match(html, /type="number"[^>]*value="0"/)
  assert.match(html, /<option value="office" selected="">Office<\/option>/)
  assert.match(html, /value="Second event".*29-02-2024/)
})

test('case creation reveals the server error beside the affected repeater date', () => {
  const path = repeater.key + '.1.date'
  const html = renderToStaticMarkup(React.createElement(MissingDetailsForm, {
    schema: {fields:[repeater]}, preview: {values:{}, missing_required_fields:[], missing_optional_fields:[repeater]}, details: {[repeater.key]: rows}, inline:true,
    apiErrors: {['template.values.' + path]: 'Review the date.'},
  }))
  assert.match(html, /aria-invalid="true" aria-describedby="validation-details.event_log.1.date"/)
  assert.match(html, /id="validation-details.event_log.1.date" role="alert"/)
  assert.equal(html.match(/aria-invalid="true"/g).length, 1)
})

test('repeater add, edit, and remove preserve row objects and submit nested dates as ISO', () => {
  let value = rows
  const render = () => elements(fieldNode(value, next => { value = next }))
  const addButton = () => render().find(node => node.type === 'button' && !node.props['aria-label'])
  addButton().props.onClick()
  assert.deepEqual(value, [...rows, {}])
  assert.equal(addButton().props.disabled, true)
  const dateControls = render().filter(node => node.props.field?.key === 'date')
  const dateInput = elements(dateControls[2].type(dateControls[2].props)).find(node => node.type === 'input')
  dateInput.props.onChange({target: {value: '2025-01-03'}})
  assert.deepEqual(value, [...rows, {date: '2025-01-03'}])
  render().find(node => node.props['aria-label'] === 'Remove Events entry 2').props.onClick()
  assert.deepEqual(value, [rows[0], {date: '2025-01-03'}])
  assert.equal(rows.length, 2)
})

test('wizard and completion panel update conditional required indicators from controlling answers', async () => {
  const preview = {values: {}, missing_required_fields: [controller], missing_optional_fields: [repeater]}
  const renderWizard = answer => renderToStaticMarkup(React.createElement(MissingDetailsForm, {
    schema: {fields: [controller, repeater]}, preview, details: {[controller.key]: answer}, inline: true,
  }))
  const renderCompletion = async answer => {
    const state = {
      ...preview, available_fields: [], available_count: 0, total_fields: 2,
      missing_required_count: 1, missing_optional_count: 1,
    }
    const hookValues = [state, {[controller.key]: answer}]
    const Component = await loadComponent('features/cases/CaseCompletionPanel.jsx', 'CaseCompletionPanel', {
      useEffect: () => {}, useState: initial => [hookValues.length ? hookValues.shift() : initial, () => {}],
      useRef: React.useRef, Link: icon, TemplateFieldInput, ...fieldValues,
    })
    return renderToStaticMarkup(React.createElement(Component, {document: {case_id: 'case', can_complete_case: true}}))
  }
  for (const render of [renderWizard, renderCompletion]) {
    const off = await render(false)
    const on = await render(true)
    assert.match(off, /Event reported \*/)
    assert.match(off, /Events \(optional for current answers\)/)
    assert.match(on, /Events \(required for current answers\)/)
    assert.doesNotMatch(on, /Events \(optional for current answers\)/)
  }
})

test('conditional requirements support all backend operators without treating false as empty', () => {
  const check = (operator, answer, value) => isTemplateFieldRequired({
    ...repeater, required_when: [{field: controller.key, operator, value}],
  }, {[controller.key]: answer}, fieldsByKey)
  assert.equal(check('equals', false, false), true)
  assert.equal(check('not_equals', false, true), true)
  assert.equal(check('not_equals', undefined, true), false)
  assert.equal(check('is_empty', undefined), true)
  assert.equal(check('is_not_empty', false), true)
  assert.equal(check('is_not_empty', 'false'), false)
})

test('row validation accepts missing optional fields and rejects missing required values or invalid dates', () => {
  assert.equal(templateFieldError(repeater, []), null)
  assert.equal(templateFieldError(repeater, rows), null)
  assert.match(templateFieldError(repeater, [...rows, {date: '2024-01-31'}]), /Title is required in Events entry 3/)
  assert.match(templateFieldError(repeater, [{title: 'Invalid date', date: '2023-02-29'}]), /valid date.*entry 1/)
  assert.match(templateFieldError(repeater, [...rows, ...rows]), /number of entries/)
  assert.equal(formatTemplateValue(repeater.item_fields[1], null), '')
})

test('wizard and completion save actions reject a partly filled repeater row', async () => {
  const draft = {[repeater.key]: [{date: '2024-02-29'}]}
  const messages = []
  const state = {
    values: {}, missing_required_fields: [], missing_optional_fields: [repeater], available_fields: [],
    available_count: 0, total_fields: 1, missing_required_count: 0, missing_optional_count: 1,
  }
  const hooksFor = (...values) => initial => [values.length ? values.shift() : initial, value => messages.push(value)]
  const Wizard = await loadComponent('features/cases/MissingDetailsForm.jsx', 'MissingDetailsForm', {
    useState: hooksFor(draft), useEffect: () => {}, useRef: () => ({current: null}), TemplateFieldInput, ...fieldValues,
  })
  const Completion = await loadComponent('features/cases/CaseCompletionPanel.jsx', 'CaseCompletionPanel', {
    useState: hooksFor(state, draft), useEffect: () => {}, useRef: () => ({current: false}),
    updateCaseTemplateDetails: () => assert.fail('Invalid rows must not reach the save API'),
    Link: icon, TemplateFieldInput, ...fieldValues,
  })
  const wizard = Wizard({
    schema: {fields: [repeater]}, preview: state, details: {},
    onApply: () => assert.fail('Invalid rows must not be applied to the wizard'),
  })
  const completion = Completion({document: {case_id: 'case', can_complete_case: true}})
  await elements(wizard).find(node => node.props.children === 'Apply details').props.onClick()
  await elements(completion).find(node => node.props.children === 'Save case details').props.onClick()
  assert.equal(messages[0], true)
  assert.equal(messages[1][repeater.key], 'Title is required in Events entry 1')
})

test('repeater summaries show labels, dates, zero and select labels after edits', () => {
  const render = value => renderToStaticMarkup(React.createElement(PopulatedFields, {
    data: {available_fields: [repeater], values: {[repeater.key]: value}},
  }))
  const html = render(rows)
  for (const text of ['Title: First event', 'Event date: 09-02-2024', 'Count: 0', 'Venue: Office', 'Title: Second event']) {
    assert.ok(html.includes(text))
  }
  assert.doesNotMatch(html, /\[object Object\]/)
  assert.match(render([{title: 'Updated event', venue: null}]), /<li>Title: Updated event<\/li>/)
})

const htmlNamespace = 'http://www.w3.org/1999/xhtml'
const textNode = textContent => ({nodeType: 3, textContent})
const element = (localName, attrs = {}, ...childNodes) => ({
  nodeType: 1, localName, namespaceURI: htmlNamespace, childNodes,
  getAttribute: name => attrs[name] ?? null,
})

test('case preview preserves the residence table and safe formatting', () => {
  const table = element('table', {},
    element('thead', {}, element('tr', {}, element('th', {scope: 'col', colspan: '2'}, textNode('Residence')))),
    element('tbody', {}, element('tr', {}, element('td', {style: 'text-align: right;'}, textNode('Address')))))
  const html = renderToStaticMarkup(renderLegalPreviewNode(table, 0))
  assert.equal(html, '<table><thead><tr><th colSpan="2" scope="col">Residence</th></tr></thead><tbody><tr><td style="text-align:right">Address</td></tr></tbody></table>')
})

const editorSchema = getSchema([StarterKit, ...legalTableExtensions])

test('shared editor schema parses native table sections and serializes safe cell attributes', () => {
  for (const [name, tag] of [
    ['legalTable', 'table'], ['legalTableHead', 'thead'], ['legalTableBody', 'tbody'],
    ['legalTableRow', 'tr'], ['legalTableHeader', 'th'], ['legalTableData', 'td'],
  ]) assert.equal(editorSchema.nodes[name].spec.parseDOM[0].tag, tag)
  const {legalTableHeader} = editorSchema.nodes
  const rule = legalTableHeader.spec.parseDOM[0]
  const attrs = rule.getAttrs(element('th', {scope: 'col', style: 'text-align: center', colspan: '2', onclick: 'bad()'}))
  assert.deepEqual(legalTableHeader.spec.toDOM(legalTableHeader.create(attrs)), ['th', {scope: 'col', style: 'text-align: center', colspan: '2'}, 0])
})

test('preview and editor table allowlists drop scripts, handlers, unsafe URLs and styles', () => {
  const unsafe = {onclick: 'alert(1)', scope: 'invalid', rowspan: '0', colspan: '1000', style: 'text-align: center; background: url(javascript:bad())'}
  const table = element('table', {onclick: 'alert(1)'}, element('tbody', {}, element('tr', {},
    element('th', unsafe, textNode('Kept'), element('script', {}, textNode('alert(1)')),
      element('a', {href: 'javascript:alert(1)'}, textNode('Bad link'))))))
  const html = renderToStaticMarkup(renderLegalPreviewNode(table, 0))
  assert.equal(html, '<table><tbody><tr><th>Kept</th></tr></tbody></table>')
  assert.deepEqual(legalElementAttributes('th', name => unsafe[name]), {})
  const {legalTableHeader} = editorSchema.nodes
  assert.deepEqual(legalTableHeader.spec.toDOM(legalTableHeader.create(unsafe)), ['th', {}, 0])
  assert.equal(safeUploadedImageSource('javascript:alert(1)'), false)
  assert.equal(safeUploadedImageSource('data:image/svg+xml;base64,AAAA'), false)
  assert.equal(safeUploadedImageSource('data:image/png;base64,AAAA'), true)
})

test('legacy v1 scalar fields and table-free documents continue to render', () => {
  const field = {key: 'details.legacy_date', field_type: 'date', label: 'Legacy date', required: true}
  const html = renderToStaticMarkup(React.createElement(TemplateFieldInput, {field, editable: true, required: true, value: '2024-04-09'}))
  assert.equal(isTemplateFieldRequired(field, {}, new Map()), true)
  assert.match(html, /Legacy date \*.*type="date" value="2024-04-09"/)
  assert.doesNotMatch(html, /09-04-2024|Add |fieldset/)
  const paragraph = element('p', {}, textNode('Legacy document'))
  assert.equal(renderToStaticMarkup(renderLegalPreviewNode(paragraph, 0)), '<p>Legacy document</p>')
})

test('card badges use backend language and version metadata and hide when unavailable', () => {
  assert.equal(templateVersionBadge('EN', 4), 'en · v4')
  assert.equal(templateVersionBadge(null, 4), null)
  assert.equal(templateVersionBadge('en', undefined), null)
  assert.equal(publishedVersionBadge({items: [{language_code: 'en', version_number: 1, published_at: '2025-01-01'}], latest_usable_versions: {en: 4}}), 'en · v4')
  assert.equal(publishedVersionBadge({items: [{language_code: 'en', version_number: 5}]}), null)
})
