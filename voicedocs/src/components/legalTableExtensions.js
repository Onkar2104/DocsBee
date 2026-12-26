import { Node } from '@tiptap/core'
import { legalElementAttributes } from './legalDocumentMarkup.js'

// Keep native table sections and header cells when round-tripping legal documents.
// Structural editing tools are outside this schema; cell content remains editable.
function tableNode(name, tag, content, options = {}) {
  return Node.create({
    name, content, ...options,
    parseHTML: () => [{tag}],
    renderHTML: () => [tag, 0],
  })
}

function tableCell(name, tag) {
  const names = tag === 'th' ? ['colspan', 'rowspan', 'scope', 'style'] : ['colspan', 'rowspan', 'style']
  return tableNode(name, tag, 'block+', {
    group: 'legalTableCell',
    isolating: true,
    addAttributes: () => Object.fromEntries(names.map(attr => [attr, {
      default: null,
      parseHTML: element => legalElementAttributes(tag, key => element.getAttribute(key))[attr] ?? null,
      renderHTML: attrs => legalElementAttributes(tag, key => key === attr ? attrs[key] : null),
    }])),
  }).extend({
    renderHTML: ({HTMLAttributes}) => [tag, legalElementAttributes(tag, key => HTMLAttributes[key]), 0],
  })
}

export const legalTableExtensions = [
  tableNode('legalTable', 'table', 'legalTableCaption? legalTableHead? legalTableBody* legalTableFoot?', {
    group: 'block', isolating: true,
  }),
  tableNode('legalTableCaption', 'caption', 'inline*'),
  tableNode('legalTableHead', 'thead', 'legalTableRow+'),
  tableNode('legalTableBody', 'tbody', 'legalTableRow+'),
  tableNode('legalTableFoot', 'tfoot', 'legalTableRow+'),
  tableNode('legalTableRow', 'tr', 'legalTableCell+'),
  tableCell('legalTableHeader', 'th'),
  tableCell('legalTableData', 'td'),
]
