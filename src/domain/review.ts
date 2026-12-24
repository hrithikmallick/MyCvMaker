import { contrastOnWhite, skillsList } from '../../dist/core.mjs'
import { entryFields, hasEntry, isTextSection, personalFields, personalValue, safeURL, sectionHeading, sectionMainText, visibleSections, type ResumeDocument, type Section } from './resume.ts'
import { filledCustomFields, isFieldEnabled, type FieldLayout } from './fields.ts'

export type Finding = { title: string; detail: string; sectionId?: string; entryId?: string; field: string }

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

// Reads free-text dates such as "Mar 2023", "03/2023" or "2023". "Present" and text without a year give undefined.
function readDate(value: string) {
  const year = /\b(?:19|20)\d{2}\b/.exec(value)?.[0]
  if (!year) return undefined
  const named = months.findIndex(name => new RegExp(`\\b${name}`, 'i').test(value))
  const numeric = /\b(0?[1-9]|1[0-2])\s*[/.-]\s*(?:19|20)\d{2}\b/.exec(value)?.[1]
  return { year: Number(year), month: named >= 0 ? named + 1 : numeric ? Number(numeric) : undefined }
}

export function endsBeforeStart(start: string, end: string) {
  const from = readDate(start)
  const to = readDate(end)
  if (!from || !to) return false
  return to.year < from.year || (to.year === from.year && !!from.month && !!to.month && to.month < from.month)
}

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
  const skills = document.sections.find(section => section.kind === 'skills')
  if (skills?.visible && isFieldEnabled(skills.fieldLayout, 'text') && skillsList(skills.text).length < 3) {
    results.push({ title: 'Add relevant skills', detail: 'List at least three skills that match the roles you are applying for.', sectionId: skills.id, field: 'text' })
  }
  for (const section of sections) {
    for (const entry of section.entries.filter(hasEntry)) {
      const target = { sectionId: section.id, entryId: entry.id }
      const required = section.kind === 'experience' ? ['title', 'company', 'start', 'end']
        : section.kind === 'education' ? ['degree', 'institution'] : ['title']
      const missing = required.find(field => isFieldEnabled(entry.fieldLayout, field) && !entry.fields[field]?.trim())
      if (missing) results.push({ title: 'Complete an entry', detail: `Add the missing details in ${sectionHeading(section)}.`, ...target, field: missing })
      const dated = (section.kind === 'experience' || section.kind === 'education') && isFieldEnabled(entry.fieldLayout, 'start') && isFieldEnabled(entry.fieldLayout, 'end')
      if (dated && endsBeforeStart(entry.fields.start ?? '', entry.fields.end ?? '')) results.push({ title: 'Check entry dates', detail: `An end date in ${sectionHeading(section)} is before its start date.`, ...target, field: 'end' })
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
const commonWords = new Set(('about after also able ability across and apply are at behalf benefits both can candidate candidates company could days developer engineer environment essential etc excellent experience experienced ' +
  'familiarity from for full good had has have here how ideal into hiring including job join junior key knowledge level looking make more most must need new offer one only open opportunity our over past people ' +
  'plus position preferred proven qualifications required requirements responsibilities role seeking senior should skills some strong such team than that the their them then there these they this those ' +
  'through time under understanding use uses using very want was well were what when where which while who will with work working would years you your').split(' '))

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
    ...visibleSections(document).map(section => ({ title: sectionHeading(section), values: sectionSearchValues(section) })),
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
