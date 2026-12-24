import { migrateV1, refreshTemplateDefaults, type ResumeDocument } from '../domain/resume'

const databaseName = 'resumekit'
const legacyKey = 'resumekit-draft-v1'
const draftsStore = 'drafts'
const metaStore = 'meta'

export class DraftConflict extends Error {
  constructor() { super('This CV changed in another tab or was removed.') }
}

export function openDrafts(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(draftsStore, { keyPath: 'id' })
      request.result.createObjectStore(metaStore)
    }
    request.onblocked = () => reject(new Error('Close other MyCvMaker tabs and try again.'))
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
  })
}

function transact<T>(db: IDBDatabase, stores: string[], mode: IDBTransactionMode,
  work: (tx: IDBTransaction, result: (value: T) => void, abort: (reason: Error) => void) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode)
    let result: T
    let reason: Error | undefined
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(reason ?? tx.error ?? new Error('Browser storage was interrupted.'))
    work(tx, value => { result = value }, error => { reason = error; tx.abort() })
  })
}

export function listDrafts(db: IDBDatabase) {
  return transact<ResumeDocument[]>(db, [draftsStore], 'readonly', (tx, done) => {
    const read = tx.objectStore(draftsStore).getAll()
    read.onsuccess = () => done(read.result.map(refreshTemplateDefaults).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
  })
}

export function readDraft(db: IDBDatabase, id: string) {
  return transact<ResumeDocument | undefined>(db, [draftsStore], 'readonly', (tx, done) => {
    const read = tx.objectStore(draftsStore).get(id)
    read.onsuccess = () => done(read.result && refreshTemplateDefaults(read.result))
  })
}

export function createDraft(db: IDBDatabase, draft: ResumeDocument) {
  return transact<ResumeDocument>(db, [draftsStore], 'readwrite', (tx, done) => {
    tx.objectStore(draftsStore).add(draft)
    done(draft)
  })
}

export function saveDraft(db: IDBDatabase, draft: ResumeDocument, expectedRevision: number) {
  return transact<ResumeDocument>(db, [draftsStore], 'readwrite', (tx, done, abort) => {
    const store = tx.objectStore(draftsStore)
    const read = store.get(draft.id)
    read.onsuccess = () => {
      if (read.result?.revision !== expectedRevision) { abort(new DraftConflict()); return }
      const next = { ...draft, revision: expectedRevision + 1, updatedAt: new Date().toISOString() }
      store.put(next)
      done(next)
    }
  })
}

export function deleteDraft(db: IDBDatabase, draft: ResumeDocument) {
  return transact<void>(db, [draftsStore], 'readwrite', (tx, done, abort) => {
    const store = tx.objectStore(draftsStore)
    const read = store.get(draft.id)
    read.onsuccess = () => {
      if (read.result?.revision !== draft.revision) { abort(new DraftConflict()); return }
      store.delete(draft.id)
      done(undefined)
    }
  })
}

export async function importLegacyDraft(db: IDBDatabase) {
  return transact<string>(db, [draftsStore, metaStore], 'readwrite', (tx, done) => {
    const meta = tx.objectStore(metaStore)
    const marker = meta.get(legacyKey)
    marker.onsuccess = () => {
      done('')
      if (marker.result) return
      let raw: string | null
      try { raw = localStorage.getItem(legacyKey) } catch { return }
      if (!raw) return
      let draft: ResumeDocument
      try { draft = migrateV1(JSON.parse(raw)) }
      catch { done('The prototype draft could not be read. You can still import a JSON backup.'); return }
      tx.objectStore(draftsStore).add(draft)
      meta.add(draft.id, legacyKey)
      done('Your prototype CV was imported.')
    }
  })
}
