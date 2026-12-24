import type { CSSProperties } from 'react'
import { contactInfo, describeEntry, hasEntry, isTextSection, personalValue, safeURL, sectionMainText, visibleSections, type ResumeDocument, type Section } from '../domain/resume'
import { filledCustomFields, type FieldLayout } from '../domain/fields'
import { getTemplate } from '../domain/templates'
import './paper.css'

function WebLink({ value }: { value: string }) {
  const url = safeURL(value)
  return url ? <a href={url} target="_blank" rel="noreferrer">{value}</a> : value
}

function AdditionalFields({ layout }: { layout?: FieldLayout }) {
  return filledCustomFields(layout).map(field => <p className="cv-custom-field" key={field.id}>
    <strong>{field.label}</strong>{': '}{field.type === 'url' ? <WebLink value={field.value.trim()} /> : field.value.trim()}
  </p>)
}

export function pagePixels(pageSize: ResumeDocument['appearance']['pageSize']) {
  return pageSize === 'Letter' ? { width: 816, height: 1056 } : { width: 210 * 96 / 25.4, height: 297 * 96 / 25.4 }
}

function DocumentSection({ section, listSkills }: { section: Section; listSkills?: boolean }) {
  const text = isTextSection(section) ? sectionMainText(section) : ''
  return <section className="cv-section" data-kind={section.kind}>
    <h2 className="cv-section-title">{section.title.trim() || 'Custom section'}</h2>
    {text && (section.kind === 'skills' && listSkills
      ? <ul className="cv-skill-list">{text.split(', ').map((skill, index) => <li key={index}>{skill}</li>)}</ul>
      : <p className="cv-section-text">{text}</p>)}
    <AdditionalFields layout={section.fieldLayout} />
    {!isTextSection(section) && section.entries.filter(hasEntry).map(entry => {
      const { title, meta, date, link, bullets } = describeEntry(section.kind, entry)
      return <div className="cv-entry" key={entry.id}>
        {(title || meta || date || link) && <div className="cv-entry-heading">
          {title && <h3>{title}</h3>}
          {meta && <p>{meta}</p>}
          {date && <p className="cv-date">{date}</p>}
          {link && <p><WebLink value={link} /></p>}
        </div>}
        <AdditionalFields layout={entry.fieldLayout} />
        {bullets.length > 0 && <ul>{bullets.map((bullet, index) => <li key={index}>{bullet}</li>)}</ul>}
      </div>
    })}
  </section>
}

export function ResumeDocumentView({ draft }: { draft: ResumeDocument }) {
  const style = draft.appearance
  const template = getTemplate(style.template)
  const name = personalValue(draft, 'name')
  const headline = personalValue(draft, 'headline')
  const contacts = contactInfo(draft)
  const sections = visibleSections(draft)
  const photo = draft.profilePhoto?.visible ? draft.profilePhoto : undefined
  const hasIdentity = !!(name || headline || contacts.length || filledCustomFields(draft.personalLayout).length)
  const hasHeader = hasIdentity || !!photo
  const nonempty = hasHeader || sections.length > 0
  const { width, height } = pagePixels(style.pageSize)
  const variables = {
    '--cv-accent': style.accent, '--cv-font': style.font, '--cv-size': `${style.fontSize}pt`,
    '--cv-margin': `${style.margin}mm`, '--cv-gap': `${style.gap}px`, '--cv-leading': style.lineHeight,
    '--cv-width': `${width}px`, '--cv-height': `${height}px`,
  } as CSSProperties

  const header = hasHeader && <header className={`cv-header${photo ? ' has-photo' : ''}`}>
    {hasIdentity && <div className="cv-identity">
      {name && <h1 className="cv-name">{name}</h1>}
      {headline && <p className="cv-headline">{headline}</p>}
      {contacts.length > 0 && <div className="cv-contact">
        {contacts.map(([key, value], index) => <span key={key}>
          {index > 0 && <span className="cv-contact-separator"> | </span>}
          {['website', 'linkedin', 'github'].includes(key) ? <WebLink value={value} /> : value}
        </span>)}
      </div>}
      <AdditionalFields layout={draft.personalLayout} />
    </div>}
    {photo && <img className={`cv-photo cv-photo-${photo.shape}`} alt="Profile photo" src={photo.src} style={{ objectPosition: `${photo.x}% ${photo.y}%` }} />}
  </header>

  const renderSections = (items: Section[]) => items.map(section => <DocumentSection key={section.id} section={section} listSkills={template.listSkills} />)
  const sideKinds = new Set<string>(template.sideSections)
  const inSide = sections.filter(section => sideKinds.has(section.kind))
  const inMain = sections.filter(section => !sideKinds.has(section.kind))
  const sidebarHeader = template.layout === 'sidebar'
  const hasSide = inSide.length > 0 || (sidebarHeader && hasHeader)

  return <article className={`paper paper-${template.id}`} style={variables} aria-label="CV document">
    {!nonempty ? <p className="cv-placeholder">Add your details to see your CV.</p>
      : !template.layout ? <>{header}{renderSections(sections)}</>
      : <>
        {!sidebarHeader && header}
        <div className={`cv-columns${hasSide && inMain.length > 0 ? ' has-two-columns' : ''}`}>
          {hasSide && <div className="cv-side">{sidebarHeader && header}{renderSections(inSide)}</div>}
          {inMain.length > 0 && <div className="cv-primary">{renderSections(inMain)}</div>}
        </div>
      </>}
  </article>
}
