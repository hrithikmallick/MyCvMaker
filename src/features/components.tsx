import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createExample, plainText, templateAppearance, type ResumeDocument } from '../domain/resume'
import { ResumeDocumentView } from '../render/ResumeDocumentView'

const sample = createExample()

export function Brand({ onClick }: { onClick: () => void }) {
  return <button type="button" className="brand" onClick={onClick} aria-label="ResumeKit home">
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span>Resume<span>Kit</span></span>
  </button>
}

export function Thumbnail({ draft, template }: { draft?: ResumeDocument; template?: string }) {
  const document = draft && (plainText(draft) || draft.profilePhoto?.visible) ? draft : sample
  const appearance = template ? templateAppearance(template) : draft?.appearance ?? document.appearance
  return <div className="thumbnail" aria-hidden="true" inert>
    <div className="thumbnail-paper"><ResumeDocumentView draft={{ ...document, appearance }} /></div>
  </div>
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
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
  return <dialog ref={ref} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose() }}>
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
