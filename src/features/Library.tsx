import { useRef, useState } from 'react'
import { createBlank, createExample, templates, type ResumeDocument } from '../domain/resume'
import { readBackup, downloadBackup } from '../storage/files'
import { Brand, createPhotoExample, Field, Modal, Thumbnail } from './components'
import { ResumeImportDialog } from './ResumeImportDialog'

type Action = { mode: 'rename' | 'delete'; draft: ResumeDocument }
const dates = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

export function Library({ drafts, loading, notice, open, create, rename, duplicate, remove }: {
  drafts: ResumeDocument[]; loading: boolean; notice: string;
  open: (draft: ResumeDocument) => void; create: (draft: ResumeDocument) => Promise<void>;
  rename: (draft: ResumeDocument, name: string) => Promise<void>; duplicate: (draft: ResumeDocument) => Promise<void>;
  remove: (draft: ResumeDocument) => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null)
  const [dialog, setDialog] = useState<Action | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('recent')
  async function run(work: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try { await work(); setDialog(null) }
    catch (error) { setMessage(error instanceof Error ? error.message : 'That change could not be completed.') }
    finally { setBusy(false) }
  }
  // Reopen an untouched example instead of adding another copy each time.
  const openExample = (withPhoto: boolean) => {
    const existing = drafts.find(draft => draft.example && !draft.targetJob && !!draft.profilePhoto === withPhoto)
    if (existing) open(existing)
    else void run(() => create(withPhoto ? createPhotoExample() : createExample()))
  }
  const examples = (style: string) => <div className="actions example-actions">
    <button type="button" className={style} disabled={busy} onClick={() => openExample(false)}>Open example CV</button>
    <button type="button" className={style} disabled={busy} onClick={() => openExample(true)}>Open photo example</button>
  </div>
  const search = query.trim().toLowerCase()
  const shown = drafts.filter(draft => !search || draft.name.toLowerCase().includes(search) || (draft.targetJob?.title ?? '').toLowerCase().includes(search))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : 0)
  return <>
    <header className="app-bar library-bar"><div className="bar-inner"><Brand onClick={() => window.scrollTo(0, 0)} /><div className="local-badge"><span /> Local workspace</div></div></header>
    <main className="library">
      <div className="library-heading">
        <div><h1>My CVs</h1><p>Create a CV and keep a separate draft for each application.</p></div>
        <div className="actions">
          <button type="button" className="button primary" disabled={busy || loading} onClick={() => void run(() => create(createBlank()))}><span aria-hidden="true">＋</span> New CV</button>
          <button type="button" className="button secondary" disabled={busy || loading} onClick={() => setImportOpen(true)}>Import resume <small>PDF or DOCX</small></button>
          <button type="button" className="button secondary" disabled={busy || loading} onClick={() => input.current?.click()}>Import backup <small>JSON</small></button>
        </div>
      </div>
      <input ref={input} type="file" accept=".json,application/json" aria-label="CV backup file" hidden onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void run(async () => create(await readBackup(file)))
      }} />
      {notice && <p className="notice" role="status">{notice}</p>}
      {message && <p className="notice warning" role="alert">{message}</p>}
      {loading ? <p role="status">Opening your drafts…</p> : drafts.length ? <>
        <div className="library-subheading"><div><h2>Drafts</h2><span>{drafts.length} {drafts.length === 1 ? 'CV' : 'CVs'}</span></div>
          {drafts.length > 3 && <div className="library-tools">
            <label className="sr-only" htmlFor="draft-search">Search CVs</label>
            <input id="draft-search" type="search" placeholder="Search CVs" value={query} onChange={event => setQuery(event.target.value)} />
            <label className="sr-only" htmlFor="draft-sort">Sort CVs</label>
            <select id="draft-sort" value={sort} onChange={event => setSort(event.target.value)}><option value="recent">Recently edited</option><option value="name">Name</option></select>
          </div>}
        </div>
        {!shown.length && <p className="muted">No CVs match “{query.trim()}”.</p>}
        <div className="draft-grid">
          {shown.map(draft => <article className="draft-card" key={draft.id}>
            <button type="button" className="draft-preview" aria-label={`Open ${draft.name}`} onClick={() => open(draft)}><Thumbnail draft={draft} /></button>
            <div className="draft-details">
              <button type="button" className="draft-name" onClick={() => open(draft)}>{draft.name}{draft.example && <span className="example-tag">Example</span>}</button>
              <p>{templates.find(template => template.id === draft.appearance.template)?.name} · {dates.format(new Date(draft.updatedAt))}</p>
              <div className="draft-actions">
                <button type="button" disabled={busy} onClick={() => { setName(draft.name); setMessage(''); setDialog({ mode: 'rename', draft }) }}>Rename</button>
                <button type="button" disabled={busy} onClick={() => void run(() => duplicate(draft))}>Duplicate</button>
                <button type="button" onClick={() => downloadBackup(draft)}>Backup</button>
                <button type="button" disabled={busy} className="danger-text draft-delete" onClick={() => { setMessage(''); setDialog({ mode: 'delete', draft }) }}>Delete</button>
              </div>
            </div>
          </article>)}
        </div>
        <div className="library-examples"><span>See how a finished CV comes together:</span>{examples('text-button')}</div>
      </> : <section className="library-empty">
        <div className="empty-copy"><h2>Build your first CV</h2><p>Start from a blank draft or see how a finished CV comes together.</p>
          {examples('button secondary')}
        </div>
        <div className="empty-preview"><Thumbnail template="editorial" /></div>
      </section>}
      <p className="library-footer">Drafts are saved in this browser. Export a backup to move them to another device.</p>
    </main>
    {importOpen && <ResumeImportDialog create={create} onClose={() => setImportOpen(false)} />}
    {dialog && <Modal title={dialog.mode === 'rename' ? 'Rename CV' : 'Delete CV'} onClose={() => setDialog(null)}>
      <form onSubmit={event => {
        event.preventDefault()
        void run(() => dialog.mode === 'rename' ? rename(dialog.draft, name.trim()) : remove(dialog.draft))
      }}>
        {dialog.mode === 'rename' ? <Field id="rename-draft" label="CV name" value={name} maxLength={80} onChange={setName} />
          : <p>Delete “{dialog.draft.name}” from this browser?</p>}
        {message && <p role="alert" className="notice warning">{message}</p>}
        <div className="actions modal-actions">
          <button type="button" className="button secondary" onClick={() => setDialog(null)}>Cancel</button>
          <button type="submit" className={`button ${dialog.mode === 'delete' ? 'danger' : 'primary'}`} disabled={busy || (dialog.mode === 'rename' && !name.trim())}>{dialog.mode === 'rename' ? 'Save name' : 'Delete CV'}</button>
        </div>
      </form>
    </Modal>}
  </>
}
