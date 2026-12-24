import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject } from 'react'
import { plainText, templates, type ResumeDocument } from '../domain/resume'
import type { Finding } from '../domain/review'
import { pagePixels, ResumeDocumentView } from '../render/ResumeDocumentView'
import { measurePdfPages } from '../render/pdfLayout'
import { downloadBackup, downloadDocx, downloadPdf, downloadText } from '../storage/files'
import { Brand, Modal } from './components'
import { ContentPanel, type FocusTarget } from './ContentPanel'
import { DesignPanel } from './DesignPanel'
import { ReviewPanel, TailorPanel } from './ReviewPanel'
import { useDraftSession } from './useDraftSession'

export type LeaveGuard = () => Promise<boolean>
const panelNames = ['Content', 'Design', 'Review', 'Tailor'] as const
type Panel = typeof panelNames[number]
const panelSymbols: Record<Panel, string> = { Content: '☰', Design: '◫', Review: '✓', Tailor: '⌖' }

export function Editor({ initial, database, startPanel = 'Content', guard, onHome, onReload, onCopy }: {
  initial: ResumeDocument; database?: IDBDatabase; startPanel?: Panel; guard: MutableRefObject<LeaveGuard | null>;
  onHome: () => void; onReload: () => Promise<void>; onCopy: (draft: ResumeDocument, mode: 'tailor' | 'recover') => Promise<void>;
}) {
  const { draft, status, edit, undo, redo, canUndo, canRedo, flush } = useDraftSession(initial, database)
  const [panel, setPanel] = useState<Panel>(startPanel)
  const [mobile, setMobile] = useState<'edit' | 'preview'>('edit')
  const [target, setTarget] = useState<FocusTarget>()
  const [exportOpen, setExportOpen] = useState(false)
  const [includeDescription, setIncludeDescription] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [zoom, setZoom] = useState('fit')
  const [scale, setScale] = useState(1)
  const [pageBreaks, setPageBreaks] = useState<number[]>([])
  const [generatingPdf, setGeneratingPdf] = useState(false)
  const editor = useRef<HTMLDivElement>(null)
  const preview = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const { width, height } = pagePixels(draft.appearance.pageSize)
  const pageCount = pageBreaks.length + 1
  const hasText = useMemo(() => !!plainText(draft), [draft])
  const hasPdfContent = hasText || !!draft.profilePhoto?.visible
  const template = templates.find(item => item.id === draft.appearance.template)
  const saveLabel = { saved: 'Saved locally', saving: 'Saving…', error: 'Changes not saved', conflict: 'Updated in another tab' }[status]

  useEffect(() => {
    const canLeave = async () => await flush() || window.confirm('Leave this CV without saving your current changes?')
    guard.current = canLeave
    return () => { if (guard.current === canLeave) guard.current = null }
  }, [flush, guard])

  useLayoutEffect(() => {
    const container = preview.current
    const paper = frame.current?.firstElementChild
    if (!container || !(paper instanceof HTMLElement)) return
    const measure = () => {
      if (container.clientWidth) {
        const styles = getComputedStyle(container)
        const usable = container.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight)
        setScale(zoom === 'fit' ? Math.max(.2, Math.min(1, usable / width)) : Number(zoom))
      }
      if (paper.offsetHeight) {
        const breaks = measurePdfPages(paper, { width, height }).slice(0, -1).map(slice => Math.round(slice.end))
        setPageBreaks(current => current.length === breaks.length && current.every((position, index) => position === breaks[index]) ? current : breaks)
      }
    }
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    observer.observe(paper)
    measure()
    return () => observer.disconnect()
  }, [draft, height, mobile, width, zoom])

  useLayoutEffect(() => {
    if (panel === 'Design' && target) document.getElementById(target.element)?.focus()
  }, [panel, target])

  function goToFinding(finding: Finding) {
    const design = finding.field === 'accent' || finding.field === 'fontSize'
    const element = design ? `style-${finding.field}` : `field-${[finding.entryId ?? finding.sectionId, finding.field].filter(Boolean).join('-')}`
    setTarget({ sectionId: finding.sectionId, element, request: Date.now() })
    setPanel(design ? 'Design' : 'Content')
    setMobile('edit')
  }

  function selectPanel(next: Panel) {
    if (next !== panel) editor.current?.scrollTo(0, 0)
    setTarget(undefined)
    setPanel(next)
    setMobile('edit')
  }

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setNotice('')
    try { await work() }
    catch (error) { setNotice(error instanceof Error ? error.message : 'That action could not be completed.') }
    finally { setBusy(false) }
  }

  async function exportPdf() {
    const paper = frame.current?.firstElementChild
    if (!(paper instanceof HTMLElement)) return
    setGeneratingPdf(true)
    try { await run(() => downloadPdf(draft, paper, { width, height })) }
    finally { setGeneratingPdf(false) }
  }

  return <div className={`editor-page mobile-${mobile}`}>
    <style>{`@page { size: ${draft.appearance.pageSize === 'Letter' ? 'letter' : 'A4'}; margin: ${draft.appearance.margin}mm; }
      @supports (box-decoration-break: clone) { @page { margin: 0; } }`}</style>
    <header className="app-bar"><div className="bar-inner editor-bar">
      <Brand onClick={onHome} />
      <button type="button" className="button back-button" onClick={onHome}><span aria-hidden="true">←</span> My CVs</button>
      <label className="sr-only" htmlFor="draft-name">CV name</label>
      <input id="draft-name" className="draft-title-input" value={draft.name} maxLength={80} onChange={event => {
        const name = event.target.value
        edit(current => ({ ...current, name }), 'draft-name')
      }} onBlur={() => { if (!draft.name.trim()) edit(current => ({ ...current, name: 'Untitled CV' }), 'draft-name') }} />
      <span className="save-label" data-state={status} role="status"><span />{saveLabel}</span>
      <button type="button" className="button primary export-button" onClick={() => { setNotice(''); setIncludeDescription(false); setExportOpen(true) }}><span aria-hidden="true">↓</span> Export</button>
    </div></header>
    <main className="workspace">
      <nav className="editor-tabs" aria-label="Editor panels">
        {panelNames.map(name => <button type="button" key={name} aria-pressed={panel === name} aria-controls="cv-editor" onClick={() => selectPanel(name)}>
          <span className="nav-icon" aria-hidden="true">{panelSymbols[name]}</span>{name}
        </button>)}
        <button type="button" className="preview-toggle" aria-controls={mobile === 'edit' ? 'cv-preview' : 'cv-editor'} onClick={() => setMobile(mobile === 'edit' ? 'preview' : 'edit')}>
          <span className="nav-icon" aria-hidden="true">{mobile === 'edit' ? '▤' : '✎'}</span>{mobile === 'edit' ? 'Preview' : 'Edit'}
        </button>
      </nav>
      <section className="editor-panel" id="cv-editor" aria-label="CV editor">
        <div className="editor-top">
          <div className="workspace-heading"><h1>CV editor</h1><div className="actions history-buttons">
            <button type="button" className="icon-button" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undo}>↶</button>
            <button type="button" className="icon-button" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={redo}>↷</button>
          </div></div>
        </div>
        <div className="editor-body" ref={editor}>
          {notice && <p className="notice warning" role="alert">{notice}</p>}
          {(status === 'error' || status === 'conflict') && <div className="notice warning" role="alert">
            <p>{status === 'conflict' ? 'This CV changed in another tab or was removed. Keep your edits as a copy or reload the saved version.' : 'Browser storage could not save this draft. You can export a JSON backup.'}</p>
            <div className="actions">
              {status === 'conflict' ? <>
                <button type="button" className="button secondary" disabled={busy} onClick={() => void run(() => onCopy(draft, 'recover'))}>Save as copy</button>
                <button type="button" className="button secondary" disabled={busy} onClick={() => { if (window.confirm('Reload and discard your unsaved edits?')) void run(onReload) }}>Reload saved CV</button>
              </> : database && <button type="button" className="button secondary" onClick={() => void flush()}>Retry save</button>}
              <button type="button" className="button secondary" onClick={() => downloadBackup(draft)}>Download backup</button>
            </div>
          </div>}
          <div hidden={panel !== 'Content'}><ContentPanel draft={draft} edit={edit} target={panel === 'Content' ? target : undefined} /></div>
          {panel === 'Design' && <DesignPanel draft={draft} edit={edit} />}
          {panel === 'Review' && <ReviewPanel draft={draft} goTo={goToFinding} />}
          {panel === 'Tailor' && <TailorPanel draft={draft} edit={edit} onCopy={() => { if (!busy) void run(async () => {
            if (database && !await flush()) throw new Error('Save your current CV before creating a job-specific copy.')
            await onCopy(draft, 'tailor')
          }) }} />}
        </div>
      </section>
      <section className="preview-pane" id="cv-preview" aria-label="Live preview">
        <div className="preview-toolbar"><div className="preview-heading"><span className="preview-symbol" aria-hidden="true">▤</span><div><h2>Live preview</h2><p>{template?.name} · {draft.appearance.pageSize}</p></div></div>
          <label className="sr-only" htmlFor="preview-zoom">Preview zoom</label><select id="preview-zoom" value={zoom} onChange={event => setZoom(event.target.value)}>
            <option value="fit">Fit to view</option><option value="0.65">65%</option><option value="0.8">80%</option><option value="1">100%</option>
          </select>
        </div>
        <div className="preview-scroll" ref={preview}>
          {pageBreaks.length > 0 && <p className="preview-note" role="status">This CV is longer than one page. The PDF will include {pageCount} pages.</p>}
          <div className={`paper-frame${pageBreaks.length ? ' has-page-breaks' : ''}`} ref={frame} style={{ '--paper-scale': scale, width: width * scale } as CSSProperties}>
            <ResumeDocumentView draft={draft} />
            {pageBreaks.map(position => <span key={position} className="pdf-page-break" style={{ top: position * scale }} aria-hidden="true" />)}
          </div>
        </div>
      </section>
    </main>
    {exportOpen && <Modal title="Export CV" className="export-dialog" onClose={() => setExportOpen(false)}>
      <p>The {draft.appearance.pageSize} PDF uses your preview’s template, colors, and photo.</p>
      <p className="muted">DOCX downloads an editable Word file in a single-column layout.</p>
      {pageBreaks.length > 0 && <p className="notice warning">Your CV spans {pageCount} pages. The download includes every page.</p>}
      {draft.example && <p className="notice">This draft includes fictional example content.</p>}
      {!hasText && <p className="notice">{hasPdfContent ? 'Add CV text to enable Word and TXT export.' : 'Add CV content to enable PDF, Word, and TXT export.'}</p>}
      {notice && <p className="notice warning" role="alert">{notice}</p>}
      {!!draft.targetJob?.description && <label className="checkbox-row"><input type="checkbox" checked={includeDescription} onChange={event => setIncludeDescription(event.target.checked)} /> Include job description in JSON backup</label>}
      <div className="actions modal-actions">
        <button type="button" className="button primary" disabled={!hasPdfContent || busy} onClick={() => void exportPdf()}>{generatingPdf ? 'Preparing PDF…' : 'Download PDF'}</button>
        <button type="button" className="button secondary" disabled={!hasText || busy} onClick={() => void run(() => downloadDocx(draft))}>Download DOCX</button>
        <button type="button" className="button secondary" disabled={!hasText} onClick={() => downloadText(draft)}>Download TXT</button>
        <button type="button" className="button secondary backup-export" onClick={() => downloadBackup(draft, includeDescription)}>Download JSON</button>
      </div>
    </Modal>}
  </div>
}
