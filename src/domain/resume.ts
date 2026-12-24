import {
  createDemo as legacyDemo, fonts, getEntryDetails, getTemplate as legacyTemplate, lines, normalize, personalFields,
  sectionDefs, skillsList, str,
} from '../../dist/core.mjs'
import { customFieldText, filledCustomFields, isFieldEnabled, maxCustomFields, type CustomFieldType, type FieldLayout } from './fields.ts'
import { getTemplate } from './templates.ts'
import { readPhoto, type ProfilePhoto } from './photo.ts'

export { colorPresets, contrastOnWhite, fonts, personalFields, safeURL } from '../../dist/core.mjs'
export { templates } from './templates.ts'
export const maxSections = 100

export type BuiltinKind = keyof typeof sectionDefs
export type SectionKind = BuiltinKind | 'custom'
export type Fields = Record<string, string>
export type Field = readonly [string, string, string, string]
export type Entry = { id: string; fields: Fields; bullets: string[]; fieldLayout?: FieldLayout }
export type Section = { id: string; kind: SectionKind; title: string; visible: boolean; text: string; entries: Entry[]; fieldLayout?: FieldLayout }
const styleKeys = ['accent', 'font', 'fontSize', 'margin', 'gap', 'lineHeight'] as const
export type StyleKey = typeof styleKeys[number]
export type Appearance = {
  template: string; pageSize: 'A4' | 'Letter'; accent: string; font: string;
  fontSize: number; margin: number; gap: number; lineHeight: number; overrides: StyleKey[];
}
export type ResumeDocument = {
  schemaVersion: 2; id: string; name: string; createdAt: string; updatedAt: string;
  revision: number; personal: Fields; sections: Section[]; appearance: Appearance;
  example: boolean; personalLayout?: FieldLayout; profilePhoto?: ProfilePhoto; targetJob?: { title: string; description: string; terms: string }
}

const customFields: Field[] = [['title', 'Entry title', 'text', 'e.g. Community volunteer'], ['description', 'Details', 'textarea', 'One bullet per line']]
const builtinKinds = Object.keys(sectionDefs) as BuiltinKind[]
const isBuiltin = (value: string): value is BuiltinKind => builtinKinds.some(kind => kind === value)
const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const text = (value: unknown, limit = 16000) => str(value).slice(0, limit)

export function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
}

export function entryFields(kind: SectionKind): readonly Field[] {
  if (kind === 'custom') return customFields
  const def = sectionDefs[kind]
  return 'fields' in def ? def.fields as unknown as Field[] : []
}

export function sectionLabel(section: Section) {
  return section.kind === 'custom' ? section.title.trim() || 'Custom section' : sectionDefs[section.kind].label
}

export function sectionHeading(section: Section) {
  return section.title.trim() || (section.kind === 'custom' ? 'Custom section' : sectionDefs[section.kind].heading)
}

export function isTextSection(section: Section) {
  return section.kind === 'summary' || section.kind === 'skills'
}

export function templateAppearance(template = 'classic', pageSize: Appearance['pageSize'] = 'A4'): Appearance {
  const { id, accent, font, fontSize, margin, gap, lineHeight } = getTemplate(template)
  return { template: id, pageSize, accent, font, fontSize, margin, gap, lineHeight, overrides: [] }
}

export function adjustAppearance<K extends StyleKey | 'pageSize'>(style: Appearance, key: K, value: Appearance[K]): Appearance {
  if (key === 'pageSize') return { ...style, [key]: value }
  const overrides = [...new Set([...style.overrides, key as StyleKey])]
  return { ...style, [key]: value, overrides }
}

export function switchTemplate(style: Appearance, id: string): Appearance {
  const next = templateAppearance(id, style.pageSize)
  const overrides = Object.fromEntries(style.overrides.map(key => [key, style[key]]))
  return { ...next, ...overrides, overrides: style.overrides }
}

// Style values the user never changed follow their template, so updated template defaults reach saved drafts.
export function refreshTemplateDefaults(document: ResumeDocument): ResumeDocument {
  return { ...document, appearance: switchTemplate(document.appearance, document.appearance.template) }
}

function makeDocument(name: string): ResumeDocument {
  const timestamp = new Date().toISOString()
  return {
    schemaVersion: 2, id: newId(), name, createdAt: timestamp, updatedAt: timestamp, revision: 0,
    personal: Object.fromEntries(personalFields.map(([key]) => [key, ''])),
    sections: builtinKinds.map(kind => makeSection(kind)), appearance: templateAppearance(), example: false,
  }
}

export function makeSection(kind: SectionKind, title = ''): Section {
  return { id: newId(), kind, title: (title.trim() || kind === 'custom') ? title : sectionDefs[kind].heading, visible: true, text: '', entries: [] }
}

export function makeEntry(kind: SectionKind): Entry {
  return { id: newId(), fields: Object.fromEntries(entryFields(kind).filter(([key]) => key !== 'description').map(([key]) => [key, ''])), bullets: [] }
}

export function createBlank() { return makeDocument('Untitled CV') }
export function createExample() { return migrateV1(legacyDemo()) }

// `reference` holds the defaults the backup's app used. Values that differ from it count as the user's
// own choices; every other value follows the current template.
function normalizeAppearance(value: unknown, reference?: Partial<Record<StyleKey, unknown>>): Appearance {
  const settings = asRecord(value)
  if (!settings) throw new Error('This backup is missing its document style.')
  const defaults = templateAppearance(getTemplate(settings.template).id, settings.pageSize === 'Letter' ? 'Letter' : 'A4')
  const range = (key: 'fontSize' | 'margin' | 'gap' | 'lineHeight', min: number, max: number) => {
    const part = settings[key]
    return typeof part === 'number' && Number.isFinite(part) ? Math.min(max, Math.max(min, part)) : defaults[key]
  }
  const normalized: Appearance = {
    ...defaults,
    accent: typeof settings.accent === 'string' && /^#[0-9a-f]{6}$/i.test(settings.accent) ? settings.accent : defaults.accent,
    font: typeof settings.font === 'string' && fonts.includes(settings.font) ? settings.font : defaults.font,
    fontSize: range('fontSize', 9, 13), margin: range('margin', 8, 25), gap: range('gap', 6, 22), lineHeight: range('lineHeight', 1.15, 1.65),
  }
  const explicit = settings.overrides
  const baseline = reference ?? defaults
  const overrides = Array.isArray(explicit) ? styleKeys.filter(key => explicit.includes(key)) : styleKeys.filter(key => normalized[key] !== baseline[key])
  return switchTemplate({ ...normalized, overrides }, normalized.template)
}

function readFields(fields: readonly Field[], value: Record<string, unknown>): Fields {
  return Object.fromEntries(fields.filter(([key]) => key !== 'description').map(([key]) => [key, text(value[key])]))
}

function readFieldLayout(input: unknown, keys: readonly string[] = []): FieldLayout | undefined {
  const source = asRecord(input)
  if (!source) return undefined
  const removed = Array.isArray(source.removed) ? keys.filter(key => (source.removed as unknown[]).includes(key)) : []
  const custom = Array.isArray(source.custom) ? source.custom.slice(0, maxCustomFields).flatMap(item => {
    const field = asRecord(item)
    const label = text(field?.label, 60).trim()
    if (!field || !label) return []
    const type: CustomFieldType = field.type === 'url' || field.type === 'textarea' ? field.type : 'text'
    return [{ id: newId(), label, type, value: text(field.value), hidden: field.hidden === true }]
  }) : []
  return { removed, custom }
}

export function migrateV1(input: unknown): ResumeDocument {
  const raw = asRecord(input)
  if (!raw || !asRecord(raw.personal) || !asRecord(raw.settings)) throw new Error('This is not a valid MyCvMaker v1 backup.')
  const old = normalize(input)
  const oldFields = old as unknown as Record<string, unknown>
  const document = makeDocument(old.documentName)
  document.example = old.example
  document.personal = old.personal
  // v1 had no overrides list; its templates (dist/core.mjs) are what unchanged values matched.
  document.appearance = normalizeAppearance(old.settings, legacyTemplate(old.settings.template))
  document.sections = old.order.filter(isBuiltin).map(kind => {
    const section = makeSection(kind)
    section.visible = !(old.hidden as string[]).includes(kind)
    if (isTextSection(section)) section.text = text(oldFields[kind])
    else {
      const items = oldFields[kind]
      if (Array.isArray(items)) section.entries = items.map((entry: Record<string, unknown>) => ({
        id: newId(), fields: readFields(entryFields(kind), entry), bullets: lines(entry.description),
      }))
    }
    return section
  })
  return document
}

export function parseBackup(input: unknown): ResumeDocument {
  const raw = asRecord(input)
  if (raw?.version === 1 && raw.schemaVersion === undefined) return migrateV1(raw)
  if (raw?.schemaVersion !== 2) throw new Error('This is not a supported MyCvMaker backup version.')
  const personal = asRecord(raw.personal)
  if (!personal || !Array.isArray(raw.sections) || raw.sections.length > maxSections) throw new Error('This backup has invalid résumé sections or personal details.')
  const document = makeDocument(text(raw.name, 80).trim() || 'Imported CV')
  document.personal = readFields(personalFields as unknown as Field[], personal)
  document.personalLayout = readFieldLayout(raw.personalLayout, personalFields.map(([key]) => key))
  document.profilePhoto = readPhoto(raw.profilePhoto)
  document.appearance = normalizeAppearance(raw.appearance)
  document.example = raw.example === true
  const seen = new Set<BuiltinKind>()
  document.sections = raw.sections.map((input: unknown) => {
    const item = asRecord(input)
    if (!item || typeof item.kind !== 'string' || !(item.kind === 'custom' || isBuiltin(item.kind))) {
      throw new Error('This backup contains an unknown section type.')
    }
    if (item.kind !== 'custom') {
      if (seen.has(item.kind)) throw new Error('This backup contains a duplicate built-in section.')
      seen.add(item.kind)
    }
    const section = makeSection(item.kind, text(item.title, 80))
    section.visible = item.visible !== false
    section.text = text(item.text)
    section.fieldLayout = readFieldLayout(item.fieldLayout, isTextSection(section) ? ['text'] : [])
    if (!Array.isArray(item.entries) || item.entries.length > 100) throw new Error('This backup contains invalid entries.')
    section.entries = item.entries.map((value: unknown) => {
      const data = asRecord(value)
      const fields = asRecord(data?.fields)
      if (!fields || !Array.isArray(data?.bullets) || data.bullets.length > 16001) throw new Error('This backup contains an invalid entry.')
      const definitions = entryFields(section.kind)
      return { id: newId(), fields: readFields(definitions, fields), bullets: data.bullets.map(bullet => text(bullet)),
        fieldLayout: readFieldLayout(data.fieldLayout, definitions.map(([key]) => key)) }
    })
    return section
  })
  const missing = builtinKinds.filter(kind => !seen.has(kind))
  if (document.sections.length + missing.length > maxSections) throw new Error('This backup has too many custom sections.')
  document.sections.push(...missing.map(kind => makeSection(kind)))
  const job = asRecord(raw.targetJob)
  if (job) document.targetJob = { title: text(job.title, 120), description: text(job.description), terms: text(job.terms, 2000) }
  return document
}

export function duplicateDocument(document: ResumeDocument, suffix = ' copy'): ResumeDocument {
  const timestamp = new Date().toISOString()
  const copy = structuredClone(document)
  const name = `${(document.name.trim() || 'Untitled CV').slice(0, 80 - suffix.length)}${suffix}`
  return { ...copy, id: newId(), name, createdAt: timestamp, updatedAt: timestamp, revision: 0 }
}

export function hasEntry(entry: Entry) {
  return Object.entries(entry.fields).some(([key, value]) => isFieldEnabled(entry.fieldLayout, key) && value.trim())
    || (isFieldEnabled(entry.fieldLayout, 'description') && entry.bullets.some(bullet => bullet.trim()))
    || filledCustomFields(entry.fieldLayout).length > 0
}

export function visibleSections(document: ResumeDocument) {
  return document.sections.filter(section => section.visible && (filledCustomFields(section.fieldLayout).length > 0 || (
    isTextSection(section) ? isFieldEnabled(section.fieldLayout, 'text') && section.text.trim() : section.entries.some(hasEntry)
  )))
}

export function describeEntry(kind: SectionKind, entry: Entry) {
  const fields = Object.fromEntries(Object.entries(entry.fields).filter(([key]) => isFieldEnabled(entry.fieldLayout, key)))
  const details = getEntryDetails(kind, fields)
  return { ...details, bullets: isFieldEnabled(entry.fieldLayout, 'description') ? entry.bullets.map(bullet => bullet.trim()).filter(Boolean) : [] }
}

export function sectionMainText(section: Section) {
  if (!isFieldEnabled(section.fieldLayout, 'text')) return ''
  if (section.kind === 'skills') return skillsList(section.text).join(', ')
  return section.text.trim()
}

export function sectionText(section: Section) {
  const fields = customFieldText(section.fieldLayout)
  if (isTextSection(section)) return [sectionMainText(section), ...fields].filter(Boolean).join('\n')
  return [...fields, ...section.entries.filter(hasEntry).flatMap(entry => {
    const { title, meta, date, link, bullets } = describeEntry(section.kind, entry)
    return [title, meta, date, link, ...customFieldText(entry.fieldLayout), ...bullets.map(bullet => `- ${bullet}`)].filter(Boolean)
  })].join('\n')
}

export function personalValue(document: ResumeDocument, key: string) {
  return isFieldEnabled(document.personalLayout, key) ? document.personal[key]?.trim() ?? '' : ''
}

export function contactInfo(document: ResumeDocument) {
  return personalFields.slice(2).map(([key]) => [key, personalValue(document, key)] as const).filter(([, value]) => value)
}

export function personalText(document: ResumeDocument) {
  return [personalValue(document, 'name'), personalValue(document, 'headline'),
    contactInfo(document).map(([, value]) => value).join(' | '), ...customFieldText(document.personalLayout)].filter(Boolean).join('\n')
}

export function plainText(document: ResumeDocument) {
  return [
    personalText(document),
    ...visibleSections(document).map(section => `${sectionHeading(section)}\n${sectionText(section)}`),
  ].filter(Boolean).join('\n\n')
}
