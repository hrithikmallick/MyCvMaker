import { useEffect, useRef, useState } from 'react'
import type { ProfilePhoto } from '../domain/photo'
import { readPhotoFile } from '../storage/photoFile'

export function PhotoControl({ photo, onChange }: { photo?: ProfilePhoto; onChange: (photo: ProfilePhoto | undefined, group?: string) => void }) {
  const picker = useRef<HTMLInputElement>(null)
  const mounted = useRef(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  async function select(file: File) {
    setBusy(true)
    setError('')
    try {
      const next = await readPhotoFile(file)
      if (mounted.current) onChange(photo ? { ...next, shape: photo.shape, visible: photo.visible } : next)
    } catch (error) { if (mounted.current) setError(error instanceof Error ? error.message : 'This image could not be added.') }
    finally { if (mounted.current) setBusy(false) }
  }

  return <section className="photo-control" aria-label="Profile photo settings">
    <div className="photo-control-main">
      <div className={`photo-thumb ${photo?.shape === 'square' ? 'photo-square' : ''}`}>
        {photo ? <img alt="Selected profile photo" src={photo.src} style={{ objectPosition: `${photo.x}% ${photo.y}%` }} /> : <span aria-hidden="true">◉</span>}
      </div>
      <div className="photo-control-info"><h3>Profile photo <span>Optional</span></h3>
        {!photo && <p>JPEG, PNG, or WebP · up to 12 MB</p>}
        <div className="actions"><button type="button" className="button secondary" disabled={busy} onClick={() => picker.current?.click()}>{busy ? 'Preparing…' : photo ? 'Replace photo' : 'Add photo'}</button>
          {photo && <button type="button" className="text-button danger-text" disabled={busy} onClick={() => { onChange(undefined); setError('') }}>Remove photo</button>}
        </div>
      </div>
      <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" aria-label="Choose profile photo" hidden onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void select(file)
      }} />
    </div>
    {error && <p className="notice warning" role="alert">{error}</p>}
    {photo && <details className="photo-options" open>
      <summary>Photo settings</summary>
      <label className="checkbox-row"><input type="checkbox" checked={photo.visible} disabled={busy} onChange={event => onChange({ ...photo, visible: event.target.checked })} /> Show photo on CV</label>
      <div className="fields">
        <div className="field"><label htmlFor="profile-photo-shape">Frame</label><select id="profile-photo-shape" disabled={busy} value={photo.shape} onChange={event => onChange({ ...photo, shape: event.target.value === 'square' ? 'square' : 'round' })}>
          <option value="round">Circle</option><option value="square">Rounded square</option>
        </select></div>
        <div className="field photo-position"><label htmlFor="profile-photo-x">Horizontal crop</label><input id="profile-photo-x" type="range" min="0" max="100" value={photo.x} disabled={busy} onChange={event => onChange({ ...photo, x: event.target.valueAsNumber }, 'photo-x')} /></div>
        <div className="field photo-position"><label htmlFor="profile-photo-y">Vertical crop</label><input id="profile-photo-y" type="range" min="0" max="100" value={photo.y} disabled={busy} onChange={event => onChange({ ...photo, y: event.target.valueAsNumber }, 'photo-y')} /></div>
      </div>
    </details>}
  </section>
}
