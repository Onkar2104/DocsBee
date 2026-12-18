import { api } from '../../lib/api'

const templatePath = id => '/templates/' + encodeURIComponent(id)
const versionPath = (id, versionId) => templatePath(id) + '/versions/' + encodeURIComponent(versionId)
const casePath = id => '/cases/' + encodeURIComponent(id)
const clientCasesPath = id => '/clients/' + encodeURIComponent(id) + '/cases'
const data = async request => (await request).data

export function fetchTemplates({ page = 1, page_size = 10, search, legal_category, case_type,
  template_kind, template_scope, language_code, preferred_case_type, include_managed = false, signal } = {}) {
  return data(api.get('/templates', { signal, params: {
    page, page_size, search: search || undefined, legal_category: legal_category || undefined,
    case_type: case_type || undefined, template_kind: template_kind || undefined,
    template_scope: template_scope || undefined, language_code: language_code || undefined,
    preferred_case_type: preferred_case_type || undefined, include_managed,
  } }))
}

export const fetchDefaultTemplate = (legal_category, case_type, language_code = 'en', signal) =>
  data(api.get('/templates/default', { params: { legal_category, case_type, language_code }, signal }))

export const fetchTemplate = (id, { include_managed = false, signal } = {}) =>
  data(api.get(templatePath(id), { params: { include_managed }, signal }))
export const createTemplate = payload => data(api.post('/templates', payload))
export const updateTemplate = (id, payload) => data(api.patch(templatePath(id), payload))
export const archiveTemplate = id => data(api.delete(templatePath(id)))

export const fetchTemplateVersions = (id, { page = 1, page_size = 10, language_code,
  include_managed = false, signal } = {}) =>
  data(api.get(templatePath(id) + '/versions', { params: {
    page, page_size, language_code: language_code || undefined, include_managed,
  }, signal }))
export const fetchTemplateVersion = (id, versionId, { include_managed = false, signal } = {}) =>
  data(api.get(versionPath(id, versionId), { params: { include_managed }, signal }))
export const createTemplateVersion = (id, payload) => data(api.post(templatePath(id) + '/versions', payload))
export const updateTemplateVersion = (id, versionId, payload) => data(api.put(versionPath(id, versionId), payload))

export const submitTemplateVersion = (id, versionId, system = false) =>
  data(api.post(versionPath(id, versionId) + '/submit', null, { params: { system } }))
export const reviewTemplateVersion = (id, versionId, payload, system = false) =>
  data(api.post(versionPath(id, versionId) + '/review', payload, { params: { system } }))
export const publishTemplateVersion = (id, versionId, system = false) =>
  data(api.post(versionPath(id, versionId) + '/publish', null, { params: { system } }))

export const previewTemplate = (id, payload, { include_managed = false, signal } = {}) =>
  data(api.post(templatePath(id) + '/preview', payload, { params: { include_managed }, signal }))
export const fetchTemplateLanguages = (id, signal) =>
  data(api.get(templatePath(id) + '/languages', { signal }))
// Translation is reviewer-only and can take longer than ordinary API requests.
export const translateTemplate = (id, payload) =>
  data(api.post(templatePath(id) + '/translate', payload, { timeout: 90000 }))

export const previewCaseTemplate = (clientId, payload, signal) =>
  data(api.post(clientCasesPath(clientId) + '/template-preview', payload, { signal }))
// Case creation and refresh can perform synchronous post-commit backup.
export const createCaseWithTemplate = (clientId, payload) =>
  data(api.post(clientCasesPath(clientId), payload, { timeout: 120000 }))
// Format the wizard's in-memory draft without creating a case or document.
export const formatCaseDraft = (clientId, payload) =>
  data(api.post(clientCasesPath(clientId) + '/draft-format', payload, { timeout: 750000 }))
export const fetchCaseTemplateDetails = (caseId, signal) =>
  data(api.get(casePath(caseId) + '/template-details', { signal }))
export const updateCaseTemplateDetails = (caseId, values) =>
  data(api.patch(casePath(caseId) + '/template-details', { values }))
export const refreshCaseTemplateDocument = (caseId, refreshToken, preserveManualEdits = false) =>
  data(api.post(casePath(caseId) + '/template-refresh', {refresh_token: refreshToken, preserve_manual_edits: preserveManualEdits}, { timeout: 120000 }))
export const finalizeTemplateCase = caseId =>
  data(api.post(casePath(caseId) + '/finalize'))

export const fetchSupportingTemplates = (caseId, {page=1, language_code, template_scope, search, signal}={}) =>
  data(api.get(casePath(caseId) + '/supporting-templates', {signal, params:{page,page_size:10,language_code,template_scope:template_scope||undefined,search:search||undefined}}))
export const previewSupportingDocument = (caseId,payload,signal) =>
  data(api.post(casePath(caseId) + '/supporting-documents/preview',payload,{signal}))
export const createSupportingDocument = (caseId,payload) =>
  data(api.post(casePath(caseId) + '/supporting-documents',payload,{timeout:120000}))
export const createBlankCaseDocument = (caseId,payload) =>
  data(api.post(casePath(caseId) + '/blank-documents',payload,{timeout:120000}))

export const saveTemplateWorkspace = (id, payload) =>
  data(api.put(templatePath(id) + '/workspace', payload, { timeout: 150000 }))

export const formatTemplateWorkspace = (id, original_content_html) =>
  data(api.post(templatePath(id) + '/format', { original_content_html, formatting_method: 'ai' }, { timeout: 180000 }))

export const createTemplateRevision = (id, versionId) =>
  data(api.post(versionPath(id, versionId) + '/revision'))

export const prepareCaseTemplate = (clientId, payload, signal) =>
  data(api.post(clientCasesPath(clientId) + '/template-prepare', payload, {signal, timeout:360000}))
export const prepareSupportingTemplate = (caseId, payload, signal) =>
  data(api.post(casePath(caseId) + '/supporting-documents/prepare', payload, {signal, timeout:360000}))




export const deleteTemplateVersion = (id, versionId) => data(api.delete(versionPath(id, versionId)))
export const restoreTemplate = id => data(api.post(templatePath(id) + '/restore'))
export const restoreTemplateVersion = (id, versionId) => data(api.post(versionPath(id, versionId) + '/restore'))
export const fetchTemplateTrash = ({page = 1, page_size = 10, signal} = {}) =>
  data(api.get('/templates/trash', {params: {page, page_size}, signal}))

export const permanentlyDeleteTemplate = id => api.delete(templatePath(id) + '/permanent')
export const permanentlyDeleteTemplateVersion = (id, versionId) => api.delete(versionPath(id, versionId) + '/permanent')
