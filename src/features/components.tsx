import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createExample, makeEntry, plainText, templateAppearance, type ResumeDocument } from '../domain/resume'
import { getTemplate } from '../domain/templates'
import { ResumeDocumentView } from '../render/ResumeDocumentView'
import templatePortrait from '../assets/template-portrait.jpg?inline'

const examplePortrait = { src: templatePortrait, visible: true, shape: 'round' as const, x: 50, y: 48 }

export function createPhotoExample() {
  const draft = createExample()
  return {
    ...draft, name: 'Photo example CV', profilePhoto: examplePortrait, appearance: templateAppearance('blue-crest'),
    personal: { ...draft.personal, name: 'Maya Rahman', email: 'maya.rahman@example.com' },
  }
}

const sample = createExample()
sample.personal = { ...sample.personal, name: 'Maya Rahman', email: 'maya.rahman@example.com', linkedin: 'linkedin.com/in/maya-example', github: '' }
sample.sections.find(section => section.kind === 'languages')?.entries.push(
  { ...makeEntry('languages'), fields: { title: 'English', level: 'Fluent' } },
  { ...makeEntry('languages'), fields: { title: 'Spanish', level: 'Professional' } },
)
sample.sections.find(section => section.kind === 'certifications')?.entries.push(
  { ...makeEntry('certifications'), fields: { title: 'Cloud Fundamentals', issuer: 'Example Institute', date: '2024' } },
)

export function Brand({ onClick }: { onClick: () => void }) {
  return <button type="button" className="brand" onClick={onClick} aria-label="MyCvMaker home">
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span>MyCv<span>Maker</span></span>
  </button>
}

export function Thumbnail({ draft, template }: { draft?: ResumeDocument; template?: string }) {
  const document = draft && (plainText(draft) || draft.profilePhoto?.visible) ? draft : sample
  const appearance = template ? templateAppearance(template) : draft?.appearance ?? document.appearance
  const profilePhoto = !draft && template && getTemplate(template).samplePortrait
    ? examplePortrait
    : document.profilePhoto
  return <div className="thumbnail" aria-hidden="true" inert>
    <div className="thumbnail-paper"><ResumeDocumentView draft={{ ...document, appearance, profilePhoto }} /></div>
  </div>
}

export function Modal({ title, onClose, children, className }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    const trigger = document.activeElement
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      if (dialog?.open) dialog.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])
  return <dialog ref={ref} className={className} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="modal-header"><h2 id={titleId}>{title}</h2><button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}>×</button></div>
    {children}
  </dialog>
}

export function Field({ id, label, value, onChange, placeholder, type = 'text', maxLength = 16000, onRemove }: {
  id: string; label: string; value: string; onChange: (value: string) => void;
  placeholder?: string; type?: string; maxLength?: number; onRemove?: () => void;
}) {
  const common = { id, value, placeholder, maxLength, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(event.target.value) }
  return <div className="field"><div className="field-label"><label htmlFor={id}>{label}</label>
    {onRemove && <button type="button" className="remove-field" aria-label={`Remove ${label} field`} title={`Remove ${label} field`} onClick={onRemove}>−</button>}
  </div>
    {type === 'textarea' ? <textarea {...common} rows={4} /> : <input {...common} type={type} />}
  </div>
}
