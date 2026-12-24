import { useLayoutEffect, useRef, useState } from 'react'
import { adjustAppearance, colorPresets, contrastOnWhite, fonts, switchTemplate, templateAppearance, templates, type Appearance, type ResumeDocument, type StyleKey } from '../domain/resume'
import type { Edit } from './ContentPanel'
import { Thumbnail } from './components'

const sliders = [
  ['fontSize', 'Body text size', 9, 13, .5, ' pt'], ['lineHeight', 'Line spacing', 1.15, 1.65, .01, '×'],
  ['margin', 'Page margins', 8, 25, 1, ' mm'], ['gap', 'Section spacing', 6, 22, 1, ' px'],
] as const

export function DesignPanel({ draft, edit, startView = 'templates' }: { draft: ResumeDocument; edit: Edit; startView?: 'templates' | 'style' }) {
  const style = draft.appearance
  const [view, setView] = useState(startView)
  const [layout, setLayout] = useState('all')
  const [focusHeading, setFocusHeading] = useState(false)
  const styleHeading = useRef<HTMLHeadingElement>(null)
  const gallery = templates.filter(template => layout === 'all' || (layout === 'two-column' ? !!template.layout : !template.layout))
  useLayoutEffect(() => {
    if (focusHeading && view === 'style') { styleHeading.current?.focus(); setFocusHeading(false) }
  }, [focusHeading, view])
  function setStyle<K extends StyleKey | 'pageSize'>(key: K, value: Appearance[K]) {
    edit(current => ({ ...current, appearance: adjustAppearance(current.appearance, key, value) }), `style-${key}`)
  }
  return <div className="panel-stack">
    <div className="segmented" role="group" aria-label="Design view">
      <button type="button" aria-pressed={view === 'templates'} onClick={() => setView('templates')}>Templates</button>
      <button type="button" aria-pressed={view === 'style'} onClick={() => { setView('style'); setFocusHeading(true) }}>Style settings</button>
    </div>
    {view === 'templates' ? <section aria-label="Templates">
      <div className="template-gallery-header">
        <h2 className="panel-title">Templates</h2>
        <div className="field"><label htmlFor="template-layout" className="sr-only">Template layout</label>
          <select id="template-layout" value={layout} onChange={event => setLayout(event.target.value)}>
            <option value="all">All layouts</option><option value="two-column">Two columns</option><option value="one-column">One column</option>
          </select>
        </div>
      </div>
      {!draft.profilePhoto && <p className="muted gallery-hint">Every template can show a profile photo. Add one in Content → Personal details.</p>}
      <div className="template-grid">{gallery.map(template => <button type="button" key={template.id} className="template-choice" aria-pressed={style.template === template.id}
        aria-labelledby={`template-name-${template.id}`} aria-describedby={`template-detail-${template.id}`} onClick={() => edit(current => ({ ...current, appearance: switchTemplate(current.appearance, template.id) }))}>
        <Thumbnail draft={draft} template={template.id} /><strong id={`template-name-${template.id}`}>{template.name}</strong><small id={`template-detail-${template.id}`}>{template.description}</small>
      </button>)}</div>
    </section> : <section className="settings-card" aria-label="Style settings">
      <h2 className="panel-title" ref={styleHeading} tabIndex={-1}>Style settings</h2>
      <div className="fields">
        <div className="field"><label htmlFor="style-font">Font family</label>
          <select id="style-font" value={style.font} onChange={event => setStyle('font', event.target.value)}>{fonts.map(font => <option key={font}>{font}</option>)}</select></div>
        <div className="field"><label htmlFor="style-pageSize">Paper size</label>
          <select id="style-pageSize" value={style.pageSize} onChange={event => setStyle('pageSize', event.target.value === 'Letter' ? 'Letter' : 'A4')}><option>A4</option><option>Letter</option></select></div>
        {sliders.map(([key, label, min, max, step, unit]) => <div className="field" key={key}>
          <label htmlFor={`style-${key}`}>{label} <span className="range-value">{style[key]}{unit}</span></label>
          <input id={`style-${key}`} type="range" min={min} max={max} step={step} value={style[key]} onChange={event => setStyle(key, event.target.valueAsNumber)} />
        </div>)}
      </div>
      <div className="field accent-field"><label htmlFor="style-accent">Accent color</label><div className="swatches">
        {colorPresets.map(color => <button type="button" key={color} className="swatch" style={{ background: color }} aria-label={`Use accent ${color}`} aria-pressed={style.accent === color} onClick={() => setStyle('accent', color)} />)}
        <input id="style-accent" type="color" value={style.accent} onChange={event => setStyle('accent', event.target.value)} />
      </div>
        {contrastOnWhite(style.accent) < 4.5 && <p className="field-hint warning-text" role="status">This color is hard to read on white. Choose a darker accent.</p>}
        <p className="field-hint">The accent also tints each template’s bands, sidebars, and rules.</p>
      </div>
      <button type="button" className="button secondary" onClick={() => edit(current => ({ ...current, appearance: templateAppearance(current.appearance.template, current.appearance.pageSize) }))}>Reset template styling</button>
    </section>}
  </div>
}
