import { parseBackup, plainText, type ResumeDocument } from '../domain/resume'

const maxBackupBytes = 32 * 1024 * 1024

export async function readBackup(file: File) {
  if (file.size > maxBackupBytes) throw new Error('Choose a MyCvMaker backup smaller than 32 MB.')
  let value: unknown
  try { value = JSON.parse(await file.text()) }
  catch { throw new Error('The file could not be read as JSON.') }
  return parseBackup(value)
}

function download(draft: ResumeDocument, content: BlobPart, type: string, extension: string) {
  const filename = draft.name.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'resume'
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${filename}.${extension}`
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadBackup(draft: ResumeDocument, includeJobDescription = false) {
  const backup = { ...draft }
  if (backup.targetJob && !includeJobDescription) backup.targetJob = { ...backup.targetJob, description: '' }
  download(draft, JSON.stringify(backup, null, 2), 'application/json', 'json')
}

export function downloadText(draft: ResumeDocument) {
  download(draft, plainText(draft), 'text/plain;charset=utf-8', 'txt')
}

export async function downloadDocx(draft: ResumeDocument) {
  const { buildDocx } = await import('./docxExport')
  download(draft, await buildDocx(draft), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx')
}

export async function downloadPdf(draft: ResumeDocument, paper: HTMLElement, size: { width: number; height: number }) {
  const { buildPdf } = await import('./pdfExport')
  const bytes = await buildPdf(paper, size, draft.name)
  download(draft, Uint8Array.from(bytes), 'application/pdf', 'pdf')
}
