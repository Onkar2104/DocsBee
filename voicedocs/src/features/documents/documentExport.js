function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

function normalizeContent(content) {
  if (!content) return '<p></p>'
  if (/<\/?[a-z][\s\S]*>/i.test(content)) return content
  return content.split(/\r?\n/).map((line) => '<p>' + (escapeHtml(line) || '<br>') + '</p>').join('')
}

function safeFileName(title) {
  return (title || 'VoiceDocs document')
    .replace(/[<>:"/\\|?*]/g, '-')
    .split('')
    .map((character) => {
      const code = character.charCodeAt(0)
      return code < 32 || code === 127 ? '-' : character
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120) || 'VoiceDocs document'
}

function sanitizePrintHtml(content) {
  const parsed = new DOMParser().parseFromString(normalizeContent(content), 'text/html')
  parsed.querySelectorAll('script,style,iframe,object,embed,svg,math,form,input,button,textarea,select').forEach((node) => node.remove())
  parsed.body.querySelectorAll('*').forEach((element) => {
    Array.from(element.attributes).forEach((attribute) => {
      const name = attribute.name.toLowerCase()
      const value = attribute.value.trim()
      if (name.startsWith('on') || name === 'srcdoc') element.removeAttribute(attribute.name)
      if (name === 'href' && !/^(https?:|mailto:|#)/i.test(value)) element.removeAttribute(attribute.name)
      if (name === 'src' && !/^(https?:|data:image\/(png|jpeg|webp);base64,)/i.test(value)) element.removeAttribute(attribute.name)
    })
  })
  return parsed.body.innerHTML
}

export async function downloadDocumentPdf(title, content, language = 'en') {
  const { default: html2pdf } = await import('html2pdf.js')
  const root = document.createElement('div')
  root.lang = language
  root.style.cssText = 'width:178mm;background:#fff;color:#202124;font-family:Arial,"Noto Sans Devanagari","Nirmala UI",sans-serif;font-size:11pt;line-height:1.55;overflow-wrap:break-word;box-sizing:border-box'
  const heading = document.createElement('h1')
  heading.textContent = title || 'VoiceDocs document'
  heading.style.cssText = 'font-size:22pt;margin:0 0 22pt'
  root.appendChild(heading)
  const body = document.createElement('div')
  body.innerHTML = sanitizePrintHtml(content)
  root.appendChild(body)
  const styles = {
    'p':'margin:0 0 9pt',
    'h2':'font-size:16pt;margin:18pt 0 9pt',
    'h3,h4,h5,h6':'margin:14pt 0 7pt',
    'ul,ol':'padding-left:28px;margin:8pt 0 14pt',
    'ol':'list-style-type:decimal',
    'ul':'list-style-type:disc',
    'li':'display:list-item;margin:3pt 0',
    'img':'max-width:100%;height:auto',
    'table':'width:100%;border-collapse:collapse',
    'td,th':'border:1px solid #cbd5e1;padding:6px',
    'blockquote':'border-left:3px solid #94a3b8;margin:10pt 0;padding-left:12px;color:#475569',
    'a':'color:#1d4ed8;text-decoration:underline'
  }
  for (const [selector, css] of Object.entries(styles)) {
    body.querySelectorAll(selector).forEach(node => { node.style.cssText = css + ';' + node.style.cssText })
  }
  const staging = document.createElement('div')
  staging.style.cssText = 'position:fixed;left:-10000px;top:0;width:178mm;pointer-events:none'
  staging.appendChild(root)
  document.body.appendChild(staging)
  try {
    await Promise.race([
      Promise.all([document.fonts?.ready, ...Array.from(root.querySelectorAll('img'), image => image.decode?.().catch(() => {}))]),
      new Promise(resolve => setTimeout(resolve, 5000))
    ])
    const name = safeFileName(title)
    const filename = name.toLowerCase().endsWith('.pdf') ? name : name + '.pdf'
    const blob = await html2pdf().set({
      margin: [18, 16, 18, 16],
      filename,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', 'img', 'blockquote'] }
    }).from(root).outputPdf('blob')
    if (!(blob instanceof Blob) || blob.size < 100 || await blob.slice(0, 5).text() !== '%PDF-') {
      throw new Error('The PDF document could not be generated correctly.')
    }
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  } finally {
    staging.remove()
  }
}

export function downloadBlobFile(blob, title) {
  if (!(blob instanceof Blob) || blob.size < 100) throw new Error('The Word document could not be generated correctly.')
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = safeFileName(title).toLowerCase().endsWith('.docx') ? safeFileName(title) : safeFileName(title) + '.docx'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  window.setTimeout(() => { anchor.remove(); URL.revokeObjectURL(url) }, 60000)
}
