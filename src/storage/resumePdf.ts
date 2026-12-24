import { getDocument, GlobalWorkerOptions, PasswordException } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { maxResumeTextSize, type ExtractedResume } from './resumeImport'

GlobalWorkerOptions.workerSrc = workerUrl

const resourceUrls = import.meta.glob<string>([
  '/node_modules/pdfjs-dist/cmaps/*.bcmap',
  '/node_modules/pdfjs-dist/cmaps/LICENSE',
  '/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}',
  '/node_modules/pdfjs-dist/standard_fonts/LICENSE_*',
], { eager: true, import: 'default', query: '?url&no-inline' })
const resources = new Map(Object.entries(resourceUrls).map(([path, url]) => [path.split('/').at(-1), url]))

class LocalPdfResources {
  async fetch({ filename }: { filename: string }) {
    const url = resources.get(filename)
    if (!url) throw new Error('PDF resource unavailable.')
    const response = await fetch(url)
    if (!response.ok) throw new Error('PDF resource unavailable.')
    return new Uint8Array(await response.arrayBuffer())
  }
}

type Fragment = { str: string; transform: number[]; width: number; height: number; hasEOL: boolean }

function pageText(items: Array<Fragment | object>) {
  const lines: string[] = []
  let line = ''
  let previous: Fragment | undefined
  for (const item of items) {
    if (!('str' in item)) continue
    const fragment = item as Fragment
    if (previous && line && Math.abs(fragment.transform[5] - previous.transform[5]) > Math.max(2, fragment.height * .35)) {
      lines.push(line.trim())
      line = ''
    }
    if (previous && line && !/\s$/.test(line) && !/^\s/.test(fragment.str)) {
      const gap = fragment.transform[4] - previous.transform[4] - previous.width
      if (gap > 24) line += '  '
      else if (gap > 1.5) line += ' '
    }
    line += fragment.str
    if (fragment.hasEOL) { lines.push(line.trim()); line = '' }
    previous = fragment
  }
  if (line.trim()) lines.push(line.trim())
  return lines.join('\n')
}

export async function extractPdfResume(buffer: ArrayBuffer, signal: AbortSignal): Promise<ExtractedResume> {
  signal.throwIfAborted()
  const task = getDocument({ data: buffer, useWasm: false, useWorkerFetch: false, BinaryDataFactory: LocalPdfResources, stopAtErrors: true })
  let teardown: Promise<void> | undefined
  const destroy = () => teardown ??= task.destroy().catch(() => {})
  const abort = () => { void destroy() }
  signal.addEventListener('abort', abort, { once: true })
  try {
    const doc = await task.promise.catch(error => {
      signal.throwIfAborted()
      if (error instanceof PasswordException) throw new Error('This PDF is password-protected. Save an unlocked copy before importing.')
      throw new Error('This PDF could not be opened. Re-export it as PDF or try a DOCX copy.', { cause: error })
    })
    if (doc.numPages > 40) throw new Error('Choose a PDF with 40 pages or fewer.')
    const pages: string[] = []
    const skipped: number[] = []
    let failed = 0
    let chars = 0
    for (let number = 1; number <= doc.numPages; number++) {
      signal.throwIfAborted()
      let extracted: string
      try {
        const page = await doc.getPage(number)
        try { extracted = pageText((await page.getTextContent()).items) }
        finally { page.cleanup() }
      } catch (error) {
        signal.throwIfAborted()
        skipped.push(number)
        failed++
        continue
      }
      const body = extracted.split('\n').filter(line => !/^(?:page\s+\d+(?:\s+of\s+\d+)?|\d{1,2})$/i.test(line.trim())).join('\n')
      if (!/\p{L}/u.test(body)) { skipped.push(number); continue }
      chars += extracted.length + 2
      if (chars > maxResumeTextSize) throw new Error('This PDF contains too much text. Import a shorter copy of your CV.')
      pages.push(extracted)
    }
    if (!pages.length && failed) throw new Error('The PDF text could not be read. Re-export it as a text-based PDF or use a DOCX copy.')
    const notices = skipped.length ? [`No usable text was read from PDF ${skipped.length === 1 ? 'page' : 'pages'} ${skipped.join(', ')}. Check those pages before continuing.`] : []
    return { text: pages.join('\n\n'), notices }
  } finally {
    signal.removeEventListener('abort', abort)
    await destroy()
  }
}
