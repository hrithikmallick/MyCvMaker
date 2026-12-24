import { useEffect, useRef, useState } from 'react'
import { duplicateDocument, type ResumeDocument } from './domain/resume'
import { Editor, type LeaveGuard } from './features/Editor'
import { Library } from './features/Library'
import { createDraft, deleteDraft, importLegacyDraft, listDrafts, openDrafts, readDraft, saveDraft } from './storage/drafts'

const libraryUrl = '#/'
const draftUrl = (id: string) => `#/cv/${id}`
const draftFromUrl = (hash: string) => /^#\/cv\/([a-f\d]{32})$/.exec(hash)?.[1]
type Active = { draft: ResumeDocument; database?: IDBDatabase; startPanel?: 'Tailor'; instance: number }

export function App() {
  const [drafts, setDrafts] = useState<ResumeDocument[]>([])
  const [active, setActive] = useState<Active>()
  const [database, setDatabase] = useState<IDBDatabase>()
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const guard = useRef<LeaveGuard | null>(null)
  const renderedRoute = useRef(libraryUrl)
  const nextInstance = useRef(0)
  const lastRoute = useRef(0)

  function showEditor(draft: ResumeDocument, db?: IDBDatabase, startPanel?: 'Tailor') {
    lastRoute.current++
    const hash = draftUrl(draft.id)
    if (window.location.hash !== hash) history.pushState(null, '', hash)
    renderedRoute.current = hash
    guard.current = null
    setActive({ draft, database: db, startPanel, instance: ++nextInstance.current })
  }

  useEffect(() => {
    let alive = true
    let connection: IDBDatabase | undefined
    async function initialize() {
      try {
        connection = await openDrafts()
        if (!alive) { connection.close(); return }
        setDatabase(connection)
        const message = await importLegacyDraft(connection)
        const list = await listDrafts(connection)
        if (!alive) return
        setNotice(message)
        setDrafts(list)
        const id = draftFromUrl(window.location.hash)
        const draft = id && list.find(value => value.id === id)
        if (draft) showEditor(draft, connection)
        else if (id) {
          history.replaceState(null, '', libraryUrl)
          setNotice('This CV is unavailable in this browser. You can import a backup from another device.')
        }
      } catch {
        if (alive) setNotice('Browser storage is unavailable. You can edit a CV and export a backup during this session.')
      } finally { if (alive) setLoading(false) }
    }
    void initialize()
    return () => { alive = false; connection?.close() }
  }, [])

  useEffect(() => {
    async function resolveRoute() {
      const target = window.location.hash || libraryUrl
      const request = ++lastRoute.current
      if (target === renderedRoute.current) return
      if (guard.current && !await guard.current()) {
        if (request === lastRoute.current) history.replaceState(null, '', renderedRoute.current)
        return
      }
      if (request !== lastRoute.current) return
      const id = draftFromUrl(target)
      try {
        const draft = id && database ? await readDraft(database, id) : undefined
        if (request !== lastRoute.current) return
        if (draft) { showEditor(draft, database); return }
        if (id) setNotice('This CV is unavailable in this browser.')
        renderedRoute.current = libraryUrl
        guard.current = null
        setActive(undefined)
        if (target !== libraryUrl) history.replaceState(null, '', libraryUrl)
        if (database) {
          const list = await listDrafts(database)
          if (request === lastRoute.current) setDrafts(list)
        }
      } catch {
        setNotice('Your saved CVs could not be opened.')
        if (request === lastRoute.current) history.replaceState(null, '', renderedRoute.current)
      }
    }
    const onHashChange = () => { if (!loading) void resolveRoute() }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [database, loading])

  async function add(draft: ResumeDocument, startPanel?: 'Tailor') {
    if (database) {
      try { await createDraft(database, draft) }
      catch { showEditor(draft, undefined, startPanel); return }
    }
    showEditor(draft, database, startPanel)
  }

  if (active) return <Editor key={active.instance} initial={active.draft} database={active.database} startPanel={active.startPanel} guard={guard}
    onHome={() => { window.location.hash = libraryUrl }}
    onReload={async () => {
      const latest = database && await readDraft(database, active.draft.id)
      if (!latest) throw new Error('The saved draft is gone. Save a copy to keep your edits.')
      showEditor(latest, database)
    }}
    onCopy={async (draft, mode) => {
      const copy = duplicateDocument(draft, mode === 'tailor' ? ' — job copy' : ' — recovered')
      if (mode === 'tailor') copy.targetJob = { title: '', description: '', terms: '' }
      if (mode === 'recover' && database) {
        await createDraft(database, copy)
        showEditor(copy, database)
      } else await add(copy, mode === 'tailor' ? 'Tailor' : undefined)
    }} />

  return <Library drafts={drafts} loading={loading} notice={notice}
    open={draft => { window.location.hash = draftUrl(draft.id) }} create={add}
    rename={async (draft, name) => {
      if (!database) throw new Error('Browser storage is unavailable.')
      try { await saveDraft(database, { ...draft, name }, draft.revision) }
      finally { setDrafts(await listDrafts(database)) }
    }} duplicate={async draft => {
      const latest = database && await readDraft(database, draft.id)
      if (!latest) throw new Error('This CV is no longer available.')
      await add(duplicateDocument(latest))
    }} remove={async draft => {
      if (!database) throw new Error('Browser storage is unavailable.')
      try { await deleteDraft(database, draft) }
      finally { setDrafts(await listDrafts(database)) }
    }} />
}
