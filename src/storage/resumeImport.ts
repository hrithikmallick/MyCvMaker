export const maxResumeFileSize = 10 * 1024 * 1024
export const maxResumeTextSize = 180_000

export type ExtractedResume = { text: string; notices: string[] }
export type DocxRequest = { buffer: ArrayBuffer; byteLimit: number }
export type DocxResponse = { result: ExtractedResume } | { error: 'size' | 'read' }

const maxDocxExpandedSize = 50 * 1024 * 1024
const oversizedDocx = 'This DOCX expands to more than 50 MB. Try a smaller copy without large attachments.'
const unreadableDocx = 'The DOCX text could not be read. Open it in your word processor and save a fresh DOCX copy.'

function validateDocx(buffer: ArrayBuffer) {
  const zip = new DataView(buffer)
  const decoder = new TextDecoder()
  const invalid = () => new Error('This file is not a readable DOCX document. Re-save it as DOCX and try again.')
  // DOCX is a ZIP archive. Check the central directory before asking Mammoth to inflate it.
  for (let end = zip.byteLength - 22; end >= Math.max(0, zip.byteLength - 65557); end--) {
    if (zip.getUint32(end, true) !== 0x06054b50 || end + 22 + zip.getUint16(end + 20, true) !== zip.byteLength) continue
    const count = zip.getUint16(end + 10, true)
    let offset = zip.getUint32(end + 16, true)
    const directoryEnd = offset + zip.getUint32(end + 12, true)
    if (directoryEnd !== end || count > 2000 || zip.getUint16(end + 4, true) || zip.getUint16(end + 6, true) || count !== zip.getUint16(end + 8, true)) throw invalid()
    let inflatedSize = 0
    let isWordDocument = false
    for (let index = 0; index < count; index++) {
      if (offset + 46 > directoryEnd || zip.getUint32(offset, true) !== 0x02014b50) throw invalid()
      const nameSize = zip.getUint16(offset + 28, true)
      const next = offset + 46 + nameSize + zip.getUint16(offset + 30, true) + zip.getUint16(offset + 32, true)
      if (next > directoryEnd) throw invalid()
      if (zip.getUint16(offset + 8, true) & 1) throw new Error('Remove the DOCX password protection before importing.')
      inflatedSize += zip.getUint32(offset + 24, true)
      if (inflatedSize > maxDocxExpandedSize) throw new Error(oversizedDocx)
      if (nameSize === 17 && decoder.decode(new Uint8Array(buffer, offset + 46, nameSize)) === 'word/document.xml') isWordDocument = true
      offset = next
    }
    if (isWordDocument && offset === directoryEnd) return
    throw invalid()
  }
  throw invalid()
}

async function extractDocx(buffer: ArrayBuffer, signal: AbortSignal): Promise<ExtractedResume> {
  validateDocx(buffer)
  signal.throwIfAborted()
  const worker = new Worker(new URL('./resumeDocx.worker.ts', import.meta.url), { type: 'module' })
  let abort = () => {}
  try {
    return await new Promise((resolve, reject) => {
      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      worker.onmessage = ({ data }: MessageEvent<DocxResponse>) => {
        if ('result' in data) resolve(data.result)
        else reject(new Error(data.error === 'size' ? oversizedDocx : unreadableDocx))
      }
      worker.onerror = worker.onmessageerror = () => reject(new Error(unreadableDocx))
      const request: DocxRequest = { buffer, byteLimit: maxDocxExpandedSize }
      worker.postMessage(request, [buffer])
    })
  } finally {
    signal.removeEventListener('abort', abort)
    worker.terminate()
  }
}

export async function extractResume(file: File, signal: AbortSignal): Promise<ExtractedResume> {
  const extension = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase()
  if (extension !== 'pdf' && extension !== 'docx') throw new Error('Choose a PDF or DOCX file. For an older Word document, first save it as DOCX.')
  if (!file.size) throw new Error('This file is empty. Choose a different CV.')
  if (file.size > maxResumeFileSize) throw new Error('Choose a PDF or DOCX file of 10 MB or less.')
  const buffer = await file.arrayBuffer()
  signal.throwIfAborted()
  let result: ExtractedResume
  if (extension === 'pdf') {
    const header = new TextDecoder().decode(buffer.slice(0, 1024))
    if (!header.includes('%PDF-')) throw new Error('This file is not a readable PDF. Re-export your document as PDF and try again.')
    const { extractPdfResume } = await import('./resumePdf')
    result = await extractPdfResume(buffer, signal)
  } else result = await extractDocx(buffer, signal)
  signal.throwIfAborted()
  if (!/[\p{L}\p{N}]/u.test(result.text)) {
    throw new Error(extension === 'pdf'
      ? 'This PDF has no selectable text. For a scan, run OCR first or import a DOCX copy.'
      : 'This DOCX has no readable text. Check whether it contains only images.')
  }
  if (result.text.length > maxResumeTextSize) throw new Error('This document contains too much text. Import a shorter copy of your CV.')
  return result
}
