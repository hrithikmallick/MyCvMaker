import { contrastOnWhite, skillsList } from '../../dist/core.mjs'
import { entryFields, hasEntry, isTextSection, personalFields, personalValue, safeURL, sectionMainText, visibleSections, type ResumeDocument, type Section } from './resume.ts'
import { filledCustomFields, isFieldEnabled, type FieldLayout } from './fields.ts'

export type Finding = { title: string; detail: string; sectionId?: string; entryId?: string; field: string }

export function reviewDocument(document: ResumeDocument): Finding[] {
  const results: Finding[] = []
  const { personal, appearance } = document
  const active = (key: string) => isFieldEnabled(document.personalLayout, key)
  if (active('name') && !personal.name.trim()) results.push({ title: 'Add your name', detail: 'A name helps employers identify your CV.', field: 'name' })
  if (active('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personal.email.trim())) results.push({ title: 'Check your email address', detail: 'Add an address employers can use to contact you.', field: 'email' })
  if (active('phone') && personal.phone.replace(/\D/g, '').length < 7) results.push({ title: 'Check your phone number', detail: 'Include an area or country code if appropriate.', field: 'phone' })
  if (appearance.fontSize < 10) results.push({ title: 'Check the body text size', detail: 'Try at least 10 pt for comfortable reading.', field: 'fontSize' })
  if (contrastOnWhite(appearance.accent) < 4.5) results.push({ title: 'Increase accent contrast', detail: 'Choose a darker accent so headings are easier to read on white.', field: 'accent' })
  for (const key of ['website', 'linkedin', 'github']) {
    if (active(key) && personal[key]?.trim() && !safeURL(personal[key])) results.push({ title: `Review your ${key} link`, detail: 'Use a valid HTTP or HTTPS web address.', field: key })
  }
  const sections = visibleSections(document)
  const isRelevant = (section: ResumeDocument['sections'][number]) => ['experience', 'education', 'projects'].includes(section.kind)
  if (!sections.some(isRelevant)) {
    const hidden = document.sections.find(section => isRelevant(section) && !section.visible && section.entries.some(hasEntry))
    const target = hidden ?? document.sections.find(section => isRelevant(section) && section.visible) ?? document.sections.find(isRelevant)
    results.push({ title: 'Show relevant experience', detail: hidden ? 'Show a relevant section when you are ready to include it in exports.' : 'Add work, education, or projects relevant to the role.', field: hidden ? 'show' : 'add', sectionId: target?.id })
  }
  for (const section of sections) {
    for (const entry of section.entries.filter(hasEntry)) {
      const target = { sectionId: section.id, entryId: entry.id }
      const required = section.kind === 'experience' ? ['title', 'company', 'start', 'end']
        : section.kind === 'education' ? ['degree', 'institution'] : ['title']
      const missing = required.find(field => isFieldEnabled(entry.fieldLayout, field) && !entry.fields[field]?.trim())
      if (missing) results.push({ title: 'Complete an entry', detail: `Add the missing details in ${section.title}.`, ...target, field: missing })
      if (isFieldEnabled(entry.fieldLayout, 'url') && entry.fields.url?.trim() && !safeURL(entry.fields.url)) results.push({ title: 'Review an entry link', detail: 'Use a valid HTTP or HTTPS web address.', ...target, field: 'url' })
      if (!isFieldEnabled(entry.fieldLayout, 'description')) continue
      if (section.kind === 'experience' && !entry.bullets.some(bullet => bullet.trim())) results.push({ title: 'Describe a responsibility or achievement', detail: 'Explain your contribution and add a real outcome when you have one.', ...target, field: 'bullets' })
      else if (entry.bullets.some(bullet => bullet.trim().split(/\s+/).length > 35)) results.push({ title: 'Shorten a long bullet', detail: 'Start with your action and keep the outcome easy to scan.', ...target, field: 'bullets' })
      if (entry.bullets.filter(bullet => bullet.trim()).length > 7) results.push({ title: 'Review a dense entry', detail: 'Lead with the bullets most relevant to the role.', ...target, field: 'bullets' })
    }
  }
  return results
}

const tokenize = (value: string) => value.normalize('NFKC').match(/\.net\b|[\p{L}\p{N}_]+(?:\+\+|#)?/giu) ?? []
const termsFromText = (value: string) => tokenize(value).join(' ').toLowerCase()
const commonWords = new Set('about after also able across and are at behalf both can company could days etc from for had has have here how into hiring including job join looking make more most must need new one only open our over past people role should some such team than that the their them then there these they this those through time under use uses using very want was were what when where which while who will with work would years you your'.split(' '))

export function suggestJobTerms(description: string, selected: string) {
  const chosen = new Set(selected.split(/[,\n]/).map(termsFromText))
  const candidates = new Map<string, { term: string; count: number }>()
  for (const term of tokenize(description)) {
    const key = term.toLowerCase()
    if ((key.length < 3 && key !== 'c#') || !/\p{L}/u.test(key) || commonWords.has(key) || chosen.has(key)) continue
    const old = candidates.get(key)
    if (old) old.count++
    else candidates.set(key, { term, count: 1 })
  }
  return Array.from(candidates.values()).sort((a, b) => b.count - a.count).slice(0, 12).map(item => item.term)
}

function customSearchValues(layout?: FieldLayout) {
  return filledCustomFields(layout).flatMap(field => [field.label, field.value])
}

function sectionSearchValues(section: Section) {
  const custom = customSearchValues(section.fieldLayout)
  if (isTextSection(section)) {
    const text = sectionMainText(section)
    return [...custom, ...(section.kind === 'skills' ? skillsList(text) : [text])]
  }
  return [...custom, ...section.entries.filter(hasEntry).flatMap(entry => [
    ...entryFields(section.kind).flatMap(([key]) => {
      if (!isFieldEnabled(entry.fieldLayout, key)) return []
      return key === 'description' ? entry.bullets : [entry.fields[key] ?? '']
    }),
    ...customSearchValues(entry.fieldLayout),
  ])]
}

export function compareJobTerms(document: ResumeDocument, input: string) {
  const sources = [
    { title: 'Personal details', values: [...personalFields.map(([key]) => personalValue(document, key)), ...customSearchValues(document.personalLayout)] },
    ...visibleSections(document).map(section => ({ title: section.title, values: sectionSearchValues(section) })),
  ].map(source => ({ title: source.title, values: source.values.map(termsFromText).filter(Boolean) }))
  const terms = new Map<string, string>()
  for (const value of input.split(/[,\n]/)) {
    const term = value.trim()
    const key = termsFromText(term)
    if (key && !terms.has(key)) terms.set(key, term)
  }
  return [...terms].map(([key, term]) => ({
    term, sections: sources.filter(source => source.values.some(value => ` ${value} `.includes(` ${key} `))).map(source => source.title),
  }))
}
