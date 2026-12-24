import { useState } from 'react'
import { isFieldEnabled, maxCustomFields, setFieldEnabled, type CustomField, type CustomFieldType, type FieldLayout } from '../domain/fields'
import { newId } from '../domain/resume'
import { Field, Modal } from './components'

type EditableField = Parameters<typeof Field>[0] & { key: string }

export function EditableFields({ label, prefix, fields, layout, update }: {
  label: string; prefix: string; fields: EditableField[]; layout?: FieldLayout;
  update: (change: (current?: FieldLayout) => FieldLayout, typingKey?: string) => void;
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState<CustomFieldType>('text')
  const extras = layout?.custom ?? []
  const removedFields = fields.filter(field => !isFieldEnabled(layout, field.key))
  const removedExtras = extras.filter(field => field.hidden)
  const setExtra = (id: string, patch: Partial<CustomField>, typingKey?: string) => update(current => ({
    ...current, custom: (current?.custom ?? []).map(field => field.id === id ? { ...field, ...patch } : field),
  }), typingKey)
  const addButtonId = `add-field-${prefix}`
  const focus = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus())
  const extraId = (id: string) => `field-${prefix}-custom-${id}`
  const restore = (id: string, action: () => void) => { action(); setOpen(false); focus(id) }
  const atLimit = extras.length >= maxCustomFields
  const canAdd = !!name.trim() && !atLimit

  function deleteRemovedField(field: CustomField) {
    if (!window.confirm(`Delete “${field.label}” and its saved value?`)) return
    update(current => ({ ...current, custom: (current?.custom ?? []).filter(item => item.id !== field.id || !item.hidden) }))
    focus(`${prefix}-new-label`)
  }

  return <div className="field-group">
    <div className="fields">
      {fields.filter(field => isFieldEnabled(layout, field.key)).map(({ key, ...field }) => <Field key={key} {...field}
        onRemove={() => { update(current => setFieldEnabled(current, key, false)); focus(addButtonId) }} />)}
      {extras.filter(field => !field.hidden).map(field => <Field id={extraId(field.id)} key={field.id} label={field.label} type={field.type}
        value={field.value} onChange={value => setExtra(field.id, { value }, extraId(field.id))}
        onRemove={() => { setExtra(field.id, { hidden: true }); focus(addButtonId) }} />)}
    </div>
    <button id={addButtonId} type="button" className="field-add" aria-label={`Add field to ${label}`} onClick={() => { setName(''); setType('text'); setOpen(true) }}>
      <span aria-hidden="true">＋</span> Add field
    </button>
    {open && <Modal title="Add a field" onClose={() => setOpen(false)}>
      <p className="muted">Add a custom field to {label}.</p>
      <form className="field-dialog" onSubmit={event => {
        event.preventDefault()
        if (!canAdd) return
        const field: CustomField = { id: newId(), label: name.trim(), type, value: '' }
        restore(extraId(field.id), () => update(current => ({ ...current, custom: [...(current?.custom ?? []), field] })))
      }}>
        <Field id={`${prefix}-new-label`} label="Field label" value={name} onChange={setName} placeholder="e.g. Portfolio, License, or Availability" maxLength={60} />
        <div className="field"><label htmlFor={`${prefix}-new-type`}>Field type</label><select id={`${prefix}-new-type`} value={type} onChange={event => setType(event.target.value as CustomFieldType)}>
          <option value="text">Short text</option><option value="textarea">Long text</option><option value="url">Web link</option>
        </select></div>
        {atLimit && <p className="notice">{removedExtras.length ? 'Delete a removed custom field to make room for a new one.' : 'This group has reached its custom field limit.'}</p>}
        <div className="actions modal-actions"><button type="button" className="button secondary" onClick={() => setOpen(false)}>Cancel</button><button type="submit" className="button primary" disabled={!canAdd}>Add field</button></div>
      </form>
      {!!(removedFields.length || removedExtras.length) && <section className="restore-fields" aria-label="Removed fields">
        <h3>Restore a field</h3>
        {removedFields.map(field => <button key={field.key} type="button" className="button secondary" onClick={() => restore(field.id, () => update(current => setFieldEnabled(current, field.key, true)))}>{field.label}</button>)}
        {removedExtras.map(field => <div className="removed-custom-field" key={field.id}>
          <button type="button" className="button secondary" onClick={() => restore(extraId(field.id), () => setExtra(field.id, { hidden: false }))}>{field.label}</button>
          <button type="button" className="text-button danger-text" aria-label={`Delete removed field ${field.label}`} onClick={() => deleteRemovedField(field)}>Delete saved field</button>
        </div>)}
      </section>}
    </Modal>}
  </div>
}
