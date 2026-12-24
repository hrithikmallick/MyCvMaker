import { useLayoutEffect, useRef, useState } from 'react'
import { describeEntry, entryFields, isTextSection, makeEntry, makeSection, maxSections, newId, personalFields, sectionHeading, sectionLabel, type Entry, type ResumeDocument, type Section } from '../domain/resume'
import { Field } from './components'
import { EditableFields } from './EditableFields'
import { PhotoControl } from './PhotoControl'

export type Edit = (update: (draft: ResumeDocument) => ResumeDocument, typingKey?: string) => void
export type FocusTarget = { sectionId?: string; element: string; request: number }

export function moveItem<T>(items: T[], index: number, target: number) {
  if (index < 0 || target < 0 || index >= items.length || target >= items.length || index === target) return items
  const next = [...items]
  const [value] = next.splice(index, 1)
  next.splice(target, 0, value)
  return next
}

type ContentProps = { draft: ResumeDocument; edit: Edit; target?: FocusTarget; onRemove?: (message: string) => void }
export function ContentPanel({ draft, edit, target, onRemove }: ContentProps) {
  const [expanded, setExpanded] = useState(() => new Set(['personal', target?.sectionId ?? 'personal']))
  const [focus, setFocus] = useState('')
  const [dropTarget, setDropTarget] = useState('')
  const drag = useRef('')
  const clickExpanded = (id: string, card?: HTMLElement | null) => {
    const opening = !expanded.has(id)
    setExpanded(previous => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    // Bring a newly opened section into view instead of leaving its fields below the fold.
    if (opening) requestAnimationFrame(() => card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }
  useLayoutEffect(() => {
    if (!target) return
    setExpanded(previous => new Set([...previous, target.sectionId ?? 'personal']))
    setFocus(target.element)
  }, [target])
  useLayoutEffect(() => {
    if (!focus) return
    const element = document.getElementById(focus)
    if (element) { element.focus(); setFocus('') }
  }, [expanded, focus, draft])

  function patchSection(id: string, update: (section: Section) => Section, key?: string) {
    edit(current => ({ ...current, sections: current.sections.map(section => section.id === id ? update(section) : section) }), key)
  }

  function changeOrder(index: number, to: number) {
    edit(current => {
      const sections = moveItem(current.sections, index, to)
      return sections === current.sections ? current : { ...current, sections }
    })
  }

  return <div className="panel-stack">
    {draft.example && <p className="notice">This CV is an example with fictional details.</p>}
    <section className="section-card personal-card">
      <div className="section-bar personal-bar"><span className="section-symbol" aria-hidden="true">◉</span>
        <button type="button" className="section-toggle" aria-controls="section-personal" aria-expanded={expanded.has('personal')} onClick={event => clickExpanded('personal', event.currentTarget.closest('section'))}>
          Personal details <span className="chevron" aria-hidden="true">›</span>
        </button>
      </div>
      <div className="section-body" id="section-personal" hidden={!expanded.has('personal')}>
        <EditableFields label="Personal details" prefix="personal" layout={draft.personalLayout} onRemove={onRemove}
          update={(change, key) => edit(current => ({ ...current, personalLayout: change(current.personalLayout) }), key)}
          fields={personalFields.map(([key, label, type, placeholder]) => ({ key, id: `field-${key}`, label, type, placeholder, value: draft.personal[key] ?? '',
            onChange: value => edit(current => ({ ...current, personal: { ...current.personal, [key]: value } }), `personal-${key}`),
          }))} />
        <PhotoControl photo={draft.profilePhoto} onChange={(profilePhoto, group) => edit(current => ({ ...current, profilePhoto }), group)} />
      </div>
    </section>
    {draft.sections.map((section, index) => {
      const label = sectionLabel(section)
      const toggleId = `section-${section.id}`
      return <section className="section-card" key={section.id} data-hidden={!section.visible} data-drop={dropTarget === section.id && drag.current !== section.id}>
        <div className="section-bar" onDragOver={event => { if (drag.current) { event.preventDefault(); setDropTarget(section.id) } }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropTarget('') }} onDrop={event => {
          event.preventDefault()
          const from = draft.sections.findIndex(item => item.id === drag.current)
          drag.current = ''
          setDropTarget('')
          changeOrder(from, index)
        }}>
          <span className="grip" title="Drag to reorder" aria-hidden="true" draggable onDragStart={event => {
            drag.current = section.id; event.dataTransfer.setData('text/plain', section.id); event.dataTransfer.effectAllowed = 'move'
          }} onDragEnd={() => { drag.current = ''; setDropTarget('') }}>⠿</span>
          <button type="button" className="section-toggle" aria-controls={toggleId} aria-expanded={expanded.has(section.id)} onClick={event => clickExpanded(section.id, event.currentTarget.closest('section'))}>
            <span className="chevron" aria-hidden="true">›</span> {label}
          </button>
          <div className="section-actions">
            <button type="button" id={`field-${section.id}-show`} className="text-button" onClick={() => patchSection(section.id, current => ({ ...current, visible: !current.visible }))} aria-label={`${section.visible ? 'Hide' : 'Show'} ${label}`}>{section.visible ? 'Hide' : 'Show'}</button>
            <button type="button" className="icon-button" aria-label={`Move ${label} up`} disabled={!index} onClick={() => changeOrder(index, index - 1)}>↑</button>
            <button type="button" className="icon-button" aria-label={`Move ${label} down`} disabled={index === draft.sections.length - 1} onClick={() => changeOrder(index, index + 1)}>↓</button>
          </div>
        </div>
        <div className="section-body" id={toggleId} hidden={!expanded.has(section.id)}>
          <div className="custom-heading">
            <Field id={`field-${section.id}-title`} label="Section heading" value={section.title} maxLength={80} placeholder={section.kind === 'custom' ? undefined : sectionHeading({ ...section, title: '' })}
              onChange={title => patchSection(section.id, current => ({ ...current, title }), `${section.id}-title`)} />
            {section.kind === 'custom' && <button type="button" className="text-button danger-text" onClick={() => {
              edit(current => ({ ...current, sections: current.sections.filter(item => item.id !== section.id) }))
              onRemove?.(`Removed the ${label} section.`)
            }}>Remove section</button>}
          </div>
          <EditableFields label={label} prefix={section.id} layout={section.fieldLayout} onRemove={onRemove}
            update={(change, key) => patchSection(section.id, current => ({ ...current, fieldLayout: change(current.fieldLayout) }), key)}
            fields={isTextSection(section) ? [{ key: 'text', id: `field-${section.id}-text`, label: sectionHeading(section), type: 'textarea', value: section.text,
              placeholder: section.kind === 'skills' ? 'Separate skills with commas or new lines' : 'Briefly describe your experience and strengths',
              onChange: text => patchSection(section.id, current => ({ ...current, text }), `${section.id}-text`),
            }] : []} />
          {!isTextSection(section) && <>
            {section.entries.map((entry, entryIndex) => {
              const putEntries = (update: (entries: Entry[]) => Entry[], key?: string) => patchSection(section.id, current => ({ ...current, entries: update(current.entries) }), key)
              const updateEntry = (update: (value: Entry) => Entry, key?: string) => putEntries(items => items.map(item => item.id === entry.id ? update(item) : item), key)
              const title = describeEntry(section.kind, entry).title || `${sectionHeading(section)} entry ${entryIndex + 1}`
              return <div className="entry-card" key={entry.id}>
                <div className="entry-bar"><strong>{title}</strong><div className="section-actions">
                  <button type="button" className="icon-button" aria-label={`Move entry ${entryIndex + 1} up`} disabled={!entryIndex} onClick={() => putEntries(items => moveItem(items, entryIndex, entryIndex - 1))}>↑</button>
                  <button type="button" className="icon-button" aria-label={`Move entry ${entryIndex + 1} down`} disabled={entryIndex === section.entries.length - 1} onClick={() => putEntries(items => moveItem(items, entryIndex, entryIndex + 1))}>↓</button>
                  <button type="button" className="text-button" aria-label={`Duplicate entry ${entryIndex + 1}`} disabled={section.entries.length >= 100} onClick={() => putEntries(items => [...items.slice(0, entryIndex + 1), { ...structuredClone(entry), id: newId() }, ...items.slice(entryIndex + 1)])}>Copy</button>
                  <button type="button" className="icon-button danger-text" aria-label={`Remove entry ${entryIndex + 1}`} onClick={() => { putEntries(items => items.filter(value => value.id !== entry.id)); onRemove?.(`Removed ${title}.`) }}>×</button>
                </div></div>
                <EditableFields label={`${label} entry ${entryIndex + 1}`} prefix={entry.id} layout={entry.fieldLayout} onRemove={onRemove}
                  update={(change, key) => updateEntry(item => ({ ...item, fieldLayout: change(item.fieldLayout) }), key)}
                  fields={entryFields(section.kind).map(([key, fieldLabel, type, placeholder]) => {
                    const id = `field-${entry.id}-${key === 'description' ? 'bullets' : key}`
                    return { key, id, label: fieldLabel, type, placeholder, value: key === 'description' ? entry.bullets.join('\n') : entry.fields[key] ?? '',
                      onChange: value => updateEntry(item => key === 'description' ? { ...item, bullets: value.replace(/\r\n/g, '\n').split('\n') } : { ...item, fields: { ...item.fields, [key]: value } }, id),
                    }
                  })} />
              </div>
            })}
            <button type="button" id={`field-${section.id}-add`} className="button add-button" disabled={section.entries.length >= 100} onClick={() => {
              const entry = makeEntry(section.kind)
              patchSection(section.id, current => ({ ...current, entries: [...current.entries, entry] }))
              setFocus(`field-${entry.id}-${entryFields(section.kind)[0][0]}`)
            }}><span aria-hidden="true">＋</span> Add entry</button>
          </>}
        </div>
      </section>
    })}
    <button type="button" className="button secondary" disabled={draft.sections.length >= maxSections} onClick={() => {
      const section = makeSection('custom', 'Custom section')
      edit(current => ({ ...current, sections: [...current.sections, section] }))
      setExpanded(previous => new Set([...previous, section.id]))
      setFocus(`field-${section.id}-title`)
    }}>＋ Add custom section</button>
  </div>
}
