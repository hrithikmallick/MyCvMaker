import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject } from 'react'
import { plainText, templates, type ResumeDocument } from '../domain/resume'
import { reviewDocument, type Finding } from '../domain/review'
import { pagePixels, ResumeDocumentView } from '../render/ResumeDocumentView'
import { measurePdfPages } from '../render/pdfLayout'
import { downloadBackup, downloadDocx, downloadPdf, downloadText } from '../storage/files'
import { Brand, Modal, useConfirm } from './components'
import { ContentPanel, type FocusTarget } from './ContentPanel'
import { DesignPanel } from './DesignPanel'
import { ReviewPanel, TailorPanel } from './ReviewPanel'
import { useDraftSession } from './useDraftSession'

export type LeaveGuard = () => Promise<boolean>
const panelNames = ['Content', 'Design', 'Review', 'Tailor'] as const
type Panel = typeof panelNames[number]
const panelSymbols: Record<Panel, string> = { Content: '☰', Design: '◫', Review: '✓', Tailor: '⌖' }
const zoomLevels = ['0.65', '0.8', '1']
const shortcut = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'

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
  const [toast, setToast] = useState({ message: '', at: 0 })
  const [ask, confirmDialog] = useConfirm()
  const history = useRef({ undo, redo })
  history.current = { undo, redo }
  const editor = useRef<HTMLDivElement>(null)
  const preview = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const { width, height } = pagePixels(draft.appearance.pageSize)
  const pageCount = pageBreaks.length + 1
  const hasText = useMemo(() => !!plainText(draft), [draft])
  const hasPdfContent = hasText || !!draft.profilePhoto?.visible
  const template = templates.find(item => item.id === draft.appearance.template)
  const findingCount = useMemo(() => reviewDocument(draft).length, [draft])
  const saveLabel = { saved: 'Saved locally', saving: 'Saving…', error: 'Changes not saved', conflict: 'Updated in another tab' }[status]

  useEffect(() => {
    const canLeave = async () => await flush() || ask('Leave without saving?', 'Leave this CV without saving your current changes?', 'Leave without saving')
    guard.current = canLeave
    return () => { if (guard.current === canLeave) guard.current = null }
  }, [ask, flush, guard])

  // Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z or Ctrl+Y redoes, everywhere except inside a dialog.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || (event.target instanceof Element && event.target.closest('dialog'))) return
      const key = event.key.toLowerCase()
      if (key === 'z' && !event.shiftKey) { event.preventDefault(); history.current.undo() }
      else if ((key === 'z' && event.shiftKey) || key === 'y') { event.preventDefault(); history.current.redo() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!toast.message) return
    const timer = setTimeout(() => setToast({ message: '', at: 0 }), 7000)
    return () => clearTimeout(timer)
  }, [toast])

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

  function onTabKey(event: React.KeyboardEvent, index: number) {
    const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? panelNames.length - 1 : move === undefined ? -1 : (index + move + panelNames.length) % panelNames.length
    if (target < 0) return
    event.preventDefault()
    selectPanel(panelNames[target])
    document.getElementById(`tab-${panelNames[target]}`)?.focus()
  }

  function stepZoom(direction: number) {
    const current = zoom === 'fit' ? scale : Number(zoom)
    const next = direction > 0 ? zoomLevels.find(level => Number(level) > current + .001) : [...zoomLevels].reverse().find(level => Number(level) < current - .001)
    if (next) setZoom(next)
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
      <span className="save-label" data-state={status} role="status" title={saveLabel}><span /><span className="save-text">{saveLabel}</span></span>
      <button type="button" className="button primary export-button" onClick={() => { setNotice(''); setIncludeDescription(false); setExportOpen(true) }}><span aria-hidden="true">↓</span> Export</button>
    </div></header>
    <main className="workspace">
      <nav className="editor-tabs" aria-label="Editor panels">
        <div className="tab-list" role="tablist" aria-label="Editor panels" aria-orientation="vertical">
          {panelNames.map((name, index) => <button type="button" role="tab" id={`tab-${name}`} key={name} aria-selected={panel === name} title={name === 'Review' && findingCount ? `${findingCount} ${findingCount === 1 ? 'issue' : 'issues'} to review` : undefined} tabIndex={panel === name ? 0 : -1} aria-controls="cv-editor"
            onClick={() => selectPanel(name)} onKeyDown={event => onTabKey(event, index)}>
            <span className="nav-icon" aria-hidden="true">{panelSymbols[name]}</span>{name}
            {name === 'Review' && findingCount > 0 && <span className="tab-badge" aria-hidden="true">{findingCount}</span>}
          </button>)}
        </div>
        <button type="button" className="preview-toggle" aria-controls={mobile === 'edit' ? 'cv-preview' : 'cv-editor'} onClick={() => setMobile(mobile === 'edit' ? 'preview' : 'edit')}>
          <span className="nav-icon" aria-hidden="true">{mobile === 'edit' ? '▤' : '✎'}</span>{mobile === 'edit' ? 'Preview' : 'Edit'}
        </button>
      </nav>
      <section className="editor-panel" id="cv-editor" role="tabpanel" aria-labelledby={`tab-${panel}`}>
        <div className="editor-top">
          <div className="workspace-heading"><h1>{panel}</h1><div className="actions history-buttons">
            <button type="button" className="icon-button" aria-label="Undo" title={`Undo (${shortcut}Z)`} aria-keyshortcuts="Control+Z Meta+Z" disabled={!canUndo} onClick={undo}>↶</button>
            <button type="button" className="icon-button" aria-label="Redo" title={`Redo (${shortcut}Shift+Z)`} aria-keyshortcuts="Control+Shift+Z Control+Y Meta+Shift+Z" disabled={!canRedo} onClick={redo}>↷</button>
          </div></div>
        </div>
        <div className="editor-body" ref={editor}>
          {notice && <p className="notice warning" role="alert">{notice}</p>}
          {(status === 'error' || status === 'conflict') && <div className="notice warning" role="alert">
            <p>{status === 'conflict' ? 'This CV changed in another tab or was removed. Keep your edits as a copy or reload the saved version.' : 'Browser storage could not save this draft. You can export a JSON backup.'}</p>
            <div className="actions">
              {status === 'conflict' ? <>
                <button type="button" className="button secondary" disabled={busy} onClick={() => void run(() => onCopy(draft, 'recover'))}>Save as copy</button>
                <button type="button" className="button secondary" disabled={busy} onClick={async () => { if (await ask('Reload saved CV?', 'Reload and discard your unsaved edits?', 'Reload')) void run(onReload) }}>Reload saved CV</button>
              </> : database && <button type="button" className="button secondary" onClick={() => void flush()}>Retry save</button>}
              <button type="button" className="button secondary" onClick={() => downloadBackup(draft)}>Download backup</button>
            </div>
          </div>}
          <div hidden={panel !== 'Content'}><ContentPanel draft={draft} edit={edit} target={panel === 'Content' ? target : undefined} onRemove={message => setToast({ message, at: Date.now() })} /></div>
          {panel === 'Design' && <DesignPanel key={target?.request ?? 'design'} draft={draft} edit={edit} startView={target ? 'style' : 'templates'} />}
          {panel === 'Review' && <ReviewPanel draft={draft} goTo={goToFinding} />}
          {panel === 'Tailor' && <TailorPanel draft={draft} edit={edit} onCopy={() => { if (!busy) void run(async () => {
            if (database && !await flush()) throw new Error('Save your current CV before creating a job-specific copy.')
            await onCopy(draft, 'tailor')
          }) }} />}
        </div>
        {toast.message && <div className="toast" role="status" key={toast.at}><span>{toast.message}</span>
          <button type="button" className="text-button" onClick={() => { undo(); setToast({ message: '', at: 0 }) }}>Undo</button>
          <button type="button" className="icon-button" aria-label="Dismiss" onClick={() => setToast({ message: '', at: 0 })}>×</button></div>}
      </section>
      <section className="preview-pane" id="cv-preview" aria-label="Live preview">
        <div className="preview-toolbar"><div className="preview-heading"><span className="preview-symbol" aria-hidden="true">▤</span><div><h2>Live preview</h2><p>{template?.name} · {draft.appearance.pageSize}</p></div></div>
          <div className="zoom-control">
            <button type="button" className="icon-button" aria-label="Zoom out" onClick={() => stepZoom(-1)} disabled={zoom === zoomLevels[0]}>−</button>
            <label className="sr-only" htmlFor="preview-zoom">Preview zoom</label><select id="preview-zoom" value={zoom} onChange={event => setZoom(event.target.value)}>
              <option value="fit">Fit to view</option>{zoomLevels.map(level => <option key={level} value={level}>{Math.round(Number(level) * 100)}%</option>)}
            </select>
            <button type="button" className="icon-button" aria-label="Zoom in" onClick={() => stepZoom(1)} disabled={zoom === zoomLevels.at(-1)}>+</button>
          </div>
        </div>
        <div className="preview-scroll" ref={preview}>
          {pageBreaks.length > 0 && <p className="preview-note" role="status">This CV is longer than one page. The PDF will include {pageCount} pages.</p>}
          {/* Links in the preview show their address on hover but do not navigate away while editing. */}
          <div className={`paper-frame${pageBreaks.length ? ' has-page-breaks' : ''}`} ref={frame} style={{ '--paper-scale': scale, width: width * scale } as CSSProperties}
            onClickCapture={event => { if (event.target instanceof Element && event.target.closest('a')) event.preventDefault() }}>
            <ResumeDocumentView draft={draft} />
            {pageBreaks.map((position, index) => <span key={position} className="pdf-page-break" data-page={`Page ${index + 2}`} style={{ top: position * scale }} aria-hidden="true" />)}
          </div>
        </div>
      </section>
    </main>
    {exportOpen && <Modal title="Export CV" className="export-dialog" onClose={() => setExportOpen(false)}>
      {pageBreaks.length > 0 && <p className="notice warning">Your CV spans {pageCount} pages. The download includes every page.</p>}
      {draft.example && <p className="notice">This draft includes fictional example content.</p>}
      {!hasText && <p className="notice">{hasPdfContent ? 'Add CV text to enable Word and TXT export.' : 'Add CV content to enable PDF, Word, and TXT export.'}</p>}
      {notice && <p className="notice warning" role="alert">{notice}</p>}
      <div className="export-options">
        <div className="export-option"><button type="button" className="button primary" disabled={!hasPdfContent || busy} onClick={() => void exportPdf()}>{generatingPdf ? 'Preparing PDF…' : 'Download PDF'}</button>
          <p>Keeps your template, colors, and photo on {draft.appearance.pageSize} paper.</p></div>
        <div className="export-option"><button type="button" className="button secondary" disabled={!hasText || busy} onClick={() => void run(() => downloadDocx(draft))}>Download DOCX</button>
          <p>Editable Word file in a single-column layout.</p></div>
        <div className="export-option"><button type="button" className="button secondary" disabled={!hasText} onClick={() => downloadText(draft)}>Download TXT</button>
          <p>Plain text for pasting into job application forms.</p></div>
      </div>
      <div className="export-option backup-option"><button type="button" className="button secondary backup-export" onClick={() => downloadBackup(draft, includeDescription)}>Download JSON</button>
        <p>Draft backup for moving this CV to another browser or device.</p>
        {!!draft.targetJob?.description && <label className="checkbox-row"><input type="checkbox" checked={includeDescription} onChange={event => setIncludeDescription(event.target.checked)} /> Include job description in JSON backup</label>}
      </div>
    </Modal>}
    {confirmDialog}
  </div>
}
