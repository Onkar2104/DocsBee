import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source = readFileSync(new URL('../src/features/cases/CaseCreationForm.jsx', import.meta.url), 'utf8')
test('case creation wizard exposes four stages and optional payment and template actions', () => {
  for (const label of ['Client information', 'Case information', 'Document', 'Payment details']) assert.ok(source.includes(label))
  assert.match(source, /wizardStep===1[\s\S]*?wizardStep===2[\s\S]*?wizardStep===3[\s\S]*?wizardStep===4/)
  assert.ok(source.includes('Skip &amp; Create Case'))
  assert.ok(source.includes('Add Payment Details'))
  assert.ok(source.includes('function validateCaseInformation'))
})
test('wizard navigation does not create records', () => {
  const navigation = source.slice(source.indexOf('function goToStep'), source.indexOf('const wizardTemplateKey'))
  assert.ok(navigation.includes('setWizardStep(next)'))
  assert.ok(!navigation.includes('createCaseWithTemplate'))
})
test('template selection uses paginated primary-template server queries and shows mismatch notice', () => {
  assert.match(source, /page_size:10/)
  assert.match(source, /template_kind:'primary'/)
  assert.ok(source.includes('wizard-template-warning'))
})

import { parseDisplayDate, formatIsoDate } from '../src/features/payments/dateUtils.js'
test('payment date accepts valid DD-MM-YYYY dates and leap days without timezone conversion',()=>{
  assert.equal(parseDisplayDate('29-02-2024'),'2024-02-29')
  assert.equal(parseDisplayDate('29-02-2023'),'')
  assert.equal(parseDisplayDate('31-04-2025'),'')
  assert.equal(formatIsoDate('2025-12-08'),'08-12-2025')
})
test('client picker loads accessible records without requiring a search term',()=>{
  const clients=readFileSync(new URL('../src/features/cases/CaseClientSearch.jsx',import.meta.url),'utf8')
  assert.match(clients,/search:term\|\|undefined/)
  assert.match(clients,/page_size:pageSize/)
  assert.match(clients,/Recently used/)
  assert.match(clients,/No accessible clients found/)
})
test('case-level payment inputs do not depend on configuration toggles',()=>{
  const compatibility=readFileSync(new URL('../src/features/payments/InitialPaymentFields.jsx',import.meta.url),'utf8')
  assert.match(compatibility,/export \{ default \} from '\.\.\/\.\.\/components\/forms\/InitialPaymentForm'/)
  const payments=readFileSync(new URL('../src/components/forms/InitialPaymentForm.jsx',import.meta.url),'utf8')
  assert.match(payments,/!alwaysOpen&&<label className="payment-initial-switch"/)
  assert.match(payments,/enabled\|\|alwaysOpen/)
  assert.match(payments,/\{alwaysOpen\?<details className="payment-additional-info"/)
})

test('draft editor is embedded and finalization sends only the selected document',()=>{
  for(const label of ['Use a template','Create a draft','Continue without a document','RichTextEditor','VoiceDictation','AIContentWarning']) assert.ok(source.includes(label))
  assert.match(source,/fullPage&&documentOption!=='template'\?null/)
  assert.match(source,/fullPage&&documentOption==='draft'\?\{draft:/)
  assert.match(source,/formatted_verified:verifiedDraft===formattedDraft/)
  assert.match(source,/wizardStep<3/)
})
