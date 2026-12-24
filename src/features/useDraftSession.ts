import { useCallback, useEffect, useRef, useState } from 'react'
import type { ResumeDocument } from '../domain/resume'
import { DraftConflict, saveDraft } from '../storage/drafts'

type History = { past: ResumeDocument[]; present: ResumeDocument; future: ResumeDocument[] }
type SaveState = 'saved' | 'saving' | 'error' | 'conflict'

export function useDraftSession(initial: ResumeDocument, database?: IDBDatabase) {
  const [history, setHistory] = useState<History>({ past: [], present: initial, future: [] })
  const [status, setStatus] = useState<SaveState>(database ? 'saved' : 'error')
  const model = useRef(history)
  const saved = useRef(initial)
  const revision = useRef(initial.revision)
  const write = useRef<Promise<boolean> | null>(null)
  const blocked = useRef(false)
  const lastTyping = useRef({ key: '', at: 0 })

  function publish(next: History) {
    model.current = next
    setHistory(next)
    if (database && !blocked.current) setStatus(next.present === saved.current && !write.current ? 'saved' : 'saving')
  }

  function edit(update: (current: ResumeDocument) => ResumeDocument, typingKey = '') {
    const { past, present, future } = model.current
    const next = update(present)
    if (next === present) return
    const at = Date.now()
    const grouped = typingKey && !future.length && lastTyping.current.key === typingKey && at - lastTyping.current.at < 900
    lastTyping.current = { key: typingKey, at }
    publish({ past: grouped ? past : [...past.slice(-49), present], present: next, future: [] })
  }

  function undo() {
    const { past, present, future } = model.current
    const previous = past.at(-1)
    if (!previous) return
    lastTyping.current.key = ''
    publish({ past: past.slice(0, -1), present: previous, future: [present, ...future] })
  }

  function redo() {
    const { past, present, future: [next, ...future] } = model.current
    if (!next) return
    lastTyping.current.key = ''
    publish({ past: [...past, present], present: next, future })
  }

  const flush = useCallback(async () => {
    if (!database || blocked.current) return false
    while (write.current || saved.current !== model.current.present) {
      if (!write.current) {
        const snapshot = model.current.present
        const pending = saveDraft(database, snapshot, revision.current).then(result => {
          revision.current = result.revision
          saved.current = snapshot
          if (model.current.present === snapshot) setStatus('saved')
          return true
        }).catch(error => {
          blocked.current = error instanceof DraftConflict
          setStatus(blocked.current ? 'conflict' : 'error')
          return false
        }).finally(() => { write.current = null })
        write.current = pending
      }
      if (!await write.current) return false
    }
    return true
  }, [database])

  useEffect(() => {
    if (!database || blocked.current || history.present === saved.current) return
    const timer = setTimeout(() => void flush(), 350)
    return () => clearTimeout(timer)
  }, [database, flush, history.present])

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (model.current.present !== saved.current || write.current || !database) { event.preventDefault(); event.returnValue = '' }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [database])

  return { draft: history.present, status, edit, undo, redo, canUndo: !!history.past.length, canRedo: !!history.future.length, flush }
}
