import { createElement } from 'react'

export const legalTableTags = ['table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td']
const legalPreviewTags = new Set([
  'h1', 'h2', 'h3', 'p', 'strong', 'em', 'ol', 'ul', 'li', 'br', 'u', 's', 'blockquote', ...legalTableTags,
])
const alignmentTags = new Set(['h1', 'h2', 'h3', 'p', 'th', 'td'])

// Only presentation and header attributes supported by the legal-template renderer.
export function legalElementAttributes(tag, read) {
  const attrs = {}
  const alignment = alignmentTags.has(tag)
    ? /^text-align\s*:\s*(left|right|center|justify)\s*;?$/.exec(read('style')?.trim() ?? '')
    : null
  if (alignment) attrs.style = 'text-align: ' + alignment[1]
  if (tag === 'th' || tag === 'td') {
    for (const key of ['colspan', 'rowspan']) {
      const value = read(key)
      if (/^[1-9][0-9]{0,2}$/.test(value ?? '')) attrs[key] = value
    }
  }
  const scope = tag === 'th' ? read('scope') : null
  if (['row', 'col', 'rowgroup', 'colgroup'].includes(scope)) attrs.scope = scope
  const start = tag === 'ol' ? read('start') : null
  if (/^[1-9][0-9]{0,5}$/.test(start ?? '')) attrs.start = start
  return attrs
}

export function renderLegalPreviewNode(node, key) {
  if (node.nodeType === 3) {
    return node.textContent.split(/(\[(?:Required|Not provided): [^\]\n]+\])/g).map((part, index) => {
      if (part.startsWith('[Required: ')) return createElement('mark', {key:index, className:'legal-placeholder-required'}, part)
      if (part.startsWith('[Not provided: ')) return createElement('span', {key:index, className:'legal-placeholder-optional'}, part)
      return part
    })
  }
  const tag = node.localName
  if (node.nodeType !== 1 || node.namespaceURI !== 'http://www.w3.org/1999/xhtml' || !legalPreviewTags.has(tag)) return null
  const attrs = legalElementAttributes(tag, name => node.getAttribute(name))
  const props = {key}
  if (attrs.style) props.style = {textAlign:attrs.style.slice('text-align: '.length)}
  if (attrs.start) props.start = Number(attrs.start)
  if (attrs.colspan) props.colSpan = Number(attrs.colspan)
  if (attrs.rowspan) props.rowSpan = Number(attrs.rowspan)
  if (attrs.scope) props.scope = attrs.scope
  return createElement(tag, props, ...Array.from(node.childNodes, renderLegalPreviewNode))
}

export function safeUploadedImageSource(value) {
  // Matches the supported raster uploads and keeps executable image formats out.
  return typeof value === 'string' && value.length <= 1398130 &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
}
