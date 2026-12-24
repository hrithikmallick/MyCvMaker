import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { maxPhotoZoom, type PhotoSize, type ProfilePhoto } from '../domain/photo'
import { PhotoFrame } from '../render/ResumeDocumentView'
import { readPhotoFile } from '../storage/photoFile'

const clamp = (value: number) => Math.round(Math.min(100, Math.max(0, value)))

export function PhotoControl({ photo, onChange }: { photo?: ProfilePhoto; onChange: (photo: ProfilePhoto | undefined, group?: string) => void }) {
  const picker = useRef<HTMLInputElement>(null)
  const mounted = useRef(true)
  const drag = useRef<{ x: number; y: number; start: ProfilePhoto } | null>(null)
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
      if (mounted.current) onChange(photo ? { ...next, shape: photo.shape, size: photo.size, visible: photo.visible } : next)
    } catch (error) { if (mounted.current) setError(error instanceof Error ? error.message : 'This image could not be added.') }
    finally { if (mounted.current) setBusy(false) }
  }

  // Dragging moves the image under the frame: convert the pointer's travel into a new focus point,
  // using how far the zoomed image overhangs the frame on each axis.
  function move(event: PointerEvent<HTMLDivElement>) {
    const image = event.currentTarget.querySelector('img')
    if (!drag.current || !image?.naturalWidth) return
    const { start, x, y } = drag.current
    const box = event.currentTarget.getBoundingClientRect().width
    const ratio = image.naturalWidth / image.naturalHeight
    const zoom = start.zoom ?? 1
    const overhangX = box * Math.max(1, ratio) * zoom - box
    const overhangY = box * Math.max(1, 1 / ratio) * zoom - box
    onChange({
      ...start,
      x: overhangX > 0 ? clamp(start.x - (event.clientX - x) / overhangX * 100) : start.x,
      y: overhangY > 0 ? clamp(start.y - (event.clientY - y) / overhangY * 100) : start.y,
    }, 'photo-drag')
  }

  const set = (patch: Partial<ProfilePhoto>, group?: string) => photo && onChange({ ...photo, ...patch }, group)
  return <section className="photo-control" aria-label="Profile photo settings">
    <div className="photo-control-main">
      <div className={`photo-thumb ${photo?.shape === 'square' ? 'photo-square' : ''}`}>
        {photo ? <PhotoFrame className="photo-crop" alt="Selected profile photo" photo={photo} /> : <span aria-hidden="true">◉</span>}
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
      <label className="checkbox-row"><input type="checkbox" checked={photo.visible} disabled={busy} onChange={event => set({ visible: event.target.checked })} /> Show photo on CV</label>
      <div className="photo-editor">
        <div className={`photo-stage${photo.shape === 'square' ? ' photo-square' : ''}`} title="Drag to position the photo" aria-hidden="true"
          onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, y: event.clientY, start: photo } }}
          onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
          <PhotoFrame className="photo-crop" alt="" photo={photo} />
        </div>
        <div className="photo-sliders">
          <p className="muted">Drag the photo or use the sliders to frame your face.</p>
          {([['zoom', 'Zoom', 100, maxPhotoZoom * 100], ['x', 'Horizontal crop', 0, 100], ['y', 'Vertical crop', 0, 100]] as const).map(([key, label, min, max]) => {
            const value = key === 'zoom' ? Math.round((photo.zoom ?? 1) * 100) : photo[key]
            return <div className="field" key={key}><label htmlFor={`profile-photo-${key}`}>{label} <span className="range-value">{value}%</span></label>
              <input id={`profile-photo-${key}`} type="range" min={min} max={max} value={value} disabled={busy}
                onChange={event => set(key === 'zoom' ? { zoom: event.target.valueAsNumber / 100 } : { [key]: event.target.valueAsNumber }, `photo-${key}`)} /></div>
          })}
          <button type="button" className="text-button" disabled={busy || (photo.x === 50 && photo.y === 50 && (photo.zoom ?? 1) === 1)} onClick={() => set({ x: 50, y: 50, zoom: 1 })}>Center and reset zoom</button>
        </div>
      </div>
      <div className="fields">
        <div className="field"><label htmlFor="profile-photo-shape">Frame</label><select id="profile-photo-shape" disabled={busy} value={photo.shape} onChange={event => set({ shape: event.target.value === 'square' ? 'square' : 'round' })}>
          <option value="round">Circle</option><option value="square">Rounded square</option>
        </select></div>
        <div className="field"><label htmlFor="profile-photo-size">Size on CV</label><select id="profile-photo-size" disabled={busy} value={photo.size ?? 'medium'} onChange={event => set({ size: event.target.value as PhotoSize })}>
          <option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option>
        </select></div>
      </div>
    </details>}
  </section>
}
