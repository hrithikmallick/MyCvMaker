import { useEffect, useRef, useState } from 'react'
import { parseImportedResume } from '../domain/parseImportedResume'
import { parseBackup, plainText, type ResumeDocument } from '../domain/resume'
import { extractResume } from '../storage/resumeImport'
import { ContentPanel } from './ContentPanel'
import { Field, Modal } from './components'

type Review = { fileName: string; source: string; notices: string[]; draft: ResumeDocument }

export function ResumeImportDialog({ onClose, create }: { onClose: () => void; create: (draft: ResumeDocument) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null)
  const pending = useRef<AbortController | null>(null)
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const [review, setReview] = useState<Review>()
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [dragging, setDragging] = useState(false)
  const reviewing = !!review

  useEffect(() => () => pending.current?.abort(), [])
  useEffect(() => { if (reviewing) reviewHeading.current?.focus() }, [reviewing])

  async function takeFile(file: File) {
    pending.current?.abort()
    const task = new AbortController()
    pending.current = task
    setReading(true)
    setMessage('')
    try {
      const result = await extractResume(file, task.signal)
      const draft = parseImportedResume(result.text, file.name)
      if (!task.signal.aborted) setReview({ fileName: file.name, source: result.text, notices: result.notices, draft })
    } catch (error) {
      if (!task.signal.aborted) setMessage(error instanceof Error ? error.message : 'This file could not be imported.')
    } finally {
      if (pending.current === task) {
        pending.current = null
        if (!task.signal.aborted) setReading(false)
      }
    }
  }

  async function save(draft: ResumeDocument) {
    if (reading || saving || !plainText(draft)) return
    setSaving(true)
    setMessage('')
    try { await create(parseBackup(draft)) }
    catch (error) { setMessage(error instanceof Error ? error.message : 'The imported CV could not be saved.') }
    finally { setSaving(false) }
  }

  return <Modal title={review ? 'Review imported CV' : 'Import a resume'} className={review ? 'resume-import-dialog resume-import-wide' : 'resume-import-dialog'} onClose={() => { if (!saving) onClose() }}>
    <input ref={input} aria-label="Resume file" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (file && !saving) void takeFile(file)
    }} />
    {message && <p className="notice warning" role="alert">{message}</p>}
    {reading && <p className="notice" role="status">Reading your resume…</p>}
    {saving && <p className="sr-only" role="status">Saving your CV draft…</p>}
    {!review ? <>
      <p>Choose a PDF or DOCX up to 10 MB. MyCvMaker reads the file in this browser and lets you review its contents before creating a draft.</p>
      <div className="dropzone" data-active={dragging} onDragOver={event => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
        onDrop={event => { event.preventDefault(); setDragging(false); const file = event.dataTransfer.files[0]; if (file && !reading) void takeFile(file) }}>
        <span aria-hidden="true">⇪</span> Drop your resume file here
      </div>
      <div className="actions modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button>
        <button type="button" className="button primary" disabled={reading} onClick={() => input.current?.click()}>Choose PDF or DOCX</button></div>
    </> : <>
      <div className="import-file-row">
        <h3 ref={reviewHeading} tabIndex={-1} className="import-file-name">{review.fileName}</h3>
        <button type="button" className="text-button" disabled={reading || saving} onClick={() => input.current?.click()}>Choose another file</button>
      </div>
      <p className="muted">Check the detected fields before saving.</p>
      {review.notices.map(notice => <p className="notice warning" key={notice}>{notice}</p>)}
      {(!review.draft.personal.name.trim() || !review.draft.personal.email.trim()) && <p className="notice">Some contact fields were left blank. You can fill them in now or in the editor.</p>}
      {review.draft.sections.some(section => section.entries.some(entry => entry.fields.title === 'Unclassified text from import')) && <p className="notice">Unclassified text is in the hidden Additional information section. You can edit it and choose whether to show it.</p>}
      <div className="resume-import-layout">
        <details className="import-source"><summary>Extracted text</summary><pre>{review.source}</pre></details>
        <section className="panel-stack import-editor" aria-label="Editable imported details" inert={saving}>
          <Field id="import-draft-name" label="CV name" value={review.draft.name} maxLength={80} onChange={name => setReview(current => current && ({ ...current, draft: { ...current.draft, name } }))} />
          <ContentPanel key={review.draft.id} draft={review.draft} edit={update => setReview(current => current && ({ ...current, draft: update(current.draft) }))} />
        </section>
      </div>
      {!plainText(review.draft) && <p className="notice">Add a contact field or some CV content to continue. You can copy details from the extracted text.</p>}
      <div className="actions modal-actions import-review-actions">
        <button type="button" className="button secondary" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="button" className="button primary" disabled={reading || saving || !plainText(review.draft)} onClick={() => void save(review.draft)}>{saving ? 'Creating draft…' : 'Create CV draft'}</button>
      </div>
    </>}
  </Modal>
}
