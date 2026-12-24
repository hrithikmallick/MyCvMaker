import test from 'node:test'
import assert from 'node:assert/strict'
import { createDemo } from '../dist/core.mjs'
import { adjustAppearance, createBlank, createExample, duplicateDocument, parseBackup, plainText, refreshTemplateDefaults, sectionHeading, switchTemplate, templateAppearance, templates } from '../src/domain/resume.ts'
import { compareJobTerms, endsBeforeStart, reviewDocument, suggestJobTerms } from '../src/domain/review.ts'
import { setFieldEnabled } from '../src/domain/fields.ts'

test('migrates older drafts while preserving text, order, hidden content, and appearance', () => {
  const old = createDemo()
  old.personal.name = 'Zoë 佐藤'
  old.settings.pageSize = 'Letter'
  old.settings.template = 'editorial'
  old.hidden.push('experience')
  old.order = ['projects', ...old.order.filter(key => key !== 'projects')]
  const next = parseBackup(old)
  assert.equal(next.sections[0].kind, 'projects')
  assert.equal(next.sections.find(section => section.kind === 'experience')?.entries[0].fields.company, 'Harbor Labs')
  assert.equal(next.appearance.pageSize, 'Letter')
  assert.equal(next.appearance.template, 'editorial')
  assert.match(plainText(next), /Zoë 佐藤/)
  assert.doesNotMatch(plainText(next), /Harbor Labs/)
})

test('keeps CV text stable and restores the selected template across all seventeen templates', () => {
  const cv = createExample()
  const source = plainText(cv)
  assert.equal(templates.length, 17)
  for (const template of templates) {
    const restored = parseBackup({ ...cv, appearance: templateAppearance(template.id, 'Letter') })
    assert.equal(plainText(restored), source)
    assert.equal(restored.appearance.template, template.id)
    assert.equal(restored.appearance.pageSize, 'Letter')
  }
})

test('uses the extended template defaults for incomplete imported styles', () => {
  const restored = parseBackup({ ...createBlank(), appearance: { template: 'ledger', accent: 'bad', margin: 120 } })
  assert.equal(restored.appearance.template, 'ledger')
  assert.equal(restored.appearance.font, 'Calibri')
  assert.equal(restored.appearance.accent, '#284c43')
  assert.equal(restored.appearance.margin, 25)
})

test('bounds photo settings on import and ignores remote and non-JPEG photo sources', () => {
  const cv = createBlank()
  const src = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 224, 0, 255, 217]).toString('base64')
  const restored = parseBackup({ ...cv, profilePhoto: { src, shape: 'square', x: 120, y: -2, visible: false, zoom: 9, size: 'large' } })
  assert.deepEqual(restored.profilePhoto, { src, shape: 'square', x: 100, y: 0, visible: false, zoom: 3, size: 'large' })
  assert.deepEqual(parseBackup({ ...cv, profilePhoto: { src, zoom: 'big', size: 'huge' } }).profilePhoto, { src, shape: 'round', x: 50, y: 50, visible: true, zoom: 1, size: 'medium' })
  assert.equal(plainText(restored), '')
  assert.equal(parseBackup({ ...cv, profilePhoto: { src: 'https://example.com/avatar.jpg' } }).profilePhoto, undefined)
  assert.equal(parseBackup({ ...cv, profilePhoto: { src: src.slice(0, -4) + 'AAAA' } }).profilePhoto, undefined)
})

test('preserves an explicitly chosen accent even when it equals the current template default', () => {
  const cv = createBlank()
  const chosenAccent = cv.appearance.accent
  cv.appearance = adjustAppearance(cv.appearance, 'accent', chosenAccent)
  const next = switchTemplate(parseBackup(cv).appearance, 'editorial')
  assert.equal(next.accent, chosenAccent)
  assert.equal(next.font, 'Georgia')
})

test('imports v2 into a new draft, including custom sections and ordered multiline bullets', () => {
  const cv = createExample()
  cv.sections.push({ id: 'example-section', kind: 'custom', title: 'Publications', visible: true, text: '', entries: [
    { id: 'example-entry', fields: { title: 'Résumé design', unexpected: 'ignored' }, bullets: ['First', 'Second'] },
  ] })
  const copy = parseBackup(JSON.parse(JSON.stringify(cv)))
  assert.notEqual(copy.id, cv.id)
  assert.notEqual(copy.sections.at(-1)?.entries[0].id, 'example-entry')
  assert.match(plainText(copy), /Publications\nRésumé design\n- First\n- Second/)
  assert.equal(copy.sections.at(-1)?.entries[0].fields.unexpected, undefined)
})

test('round-trips migrated entries with more than 200 bullet lines', () => {
  const old = createDemo()
  old.experience[0].description = Array.from({ length: 220 }, (_, index) => `Bullet ${index + 1}`).join('\n')
  const migrated = parseBackup(old)
  const reimported = parseBackup(JSON.parse(JSON.stringify(migrated)))
  assert.match(plainText(reimported), /Bullet 220/)
})

test('rejects unsupported versions, missing personal data, and malformed v2 entries', () => {
  assert.throws(() => parseBackup({ schemaVersion: 3 }), /supported/)
  assert.throws(() => parseBackup({ version: 1, personal: [], settings: {} }), /valid/)
  const cv = createBlank()
  assert.throws(() => parseBackup({ ...cv, sections: [{ kind: 'experience', entries: [{ fields: {}, bullets: 'invalid' }] }] }), /invalid entry/)
})

test('counts restored built-in sections against the import limit', () => {
  const cv = createBlank()
  const custom = Array.from({ length: 93 }, () => ({ kind: 'custom', title: 'Custom section', entries: [] }))
  assert.equal(parseBackup({ ...cv, sections: custom.slice(1) }).sections.length, 100)
  assert.throws(() => parseBackup({ ...cv, sections: custom }), /too many/)
})

test('duplicating a CV does not share content with the original', () => {
  const original = createExample()
  const copy = duplicateDocument(original)
  copy.sections.find(section => section.kind === 'experience')!.entries[0].fields.title = 'Changed'
  assert.notEqual(copy.id, original.id)
  assert.doesNotMatch(plainText(original), /Changed/)
})

test('compares exact C++, C#, and .NET terms against visible CV content', () => {
  const cv = createBlank()
  cv.targetJob = { title: 'Developer', description: 'Employer description', terms: '' }
  const skills = cv.sections.find(section => section.kind === 'skills')!
  skills.text = 'React, C++, C#, .NET'
  const summary = cv.sections.find(section => section.kind === 'summary')!
  summary.text = 'GraphQL'
  summary.visible = false
  const match = compareJobTerms(cv, 'react\nC++, C#, .NET, C, Act, GraphQL, react').map(({ term, sections }) => [term, sections.length > 0])
  assert.deepEqual(match, [['react', true], ['C++', true], ['C#', true], ['.NET', true], ['C', false], ['Act', false], ['GraphQL', false]])
  assert.doesNotMatch(plainText(cv), /Employer description/)
})

test('matches job phrases inside one visible field, skill, or bullet', () => {
  const cv = createBlank()
  cv.personal.name = 'Jordan'
  cv.personal.headline = 'Developer'
  cv.personalLayout = { custom: [{ id: 'focus', label: 'Technical focus', type: 'text', value: 'Mobile engineering' }] }
  const skills = cv.sections.find(section => section.kind === 'skills')!
  skills.text = 'React, Native\nTypeScript, React Navigation'
  const experience = cv.sections.find(section => section.kind === 'experience')!
  experience.entries = [
    { id: 'role', fields: { title: 'Software Engineer', company: 'North Labs', location: 'London' }, bullets: ['Built with Expo', 'Released monthly', 'Maintained offline sync'] },
  ]
  const terms = 'react native, Native TypeScript, React Navigation, Jordan Developer, Technical focus, focus Mobile, Mobile engineering, Engineer North, Labs London, Expo Released, offline sync'
  const matches = Object.fromEntries(compareJobTerms(cv, terms).map(result => [result.term, result.sections]))
  assert.deepEqual(matches, {
    'react native': [], 'Native TypeScript': [], 'React Navigation': ['Skills'], 'Jordan Developer': [],
    'Technical focus': ['Personal details'], 'focus Mobile': [], 'Mobile engineering': ['Personal details'],
    'Engineer North': [], 'Labs London': [], 'Expo Released': [], 'offline sync': ['Experience'],
  })
  skills.text += ', React Native'
  assert.deepEqual(compareJobTerms(cv, 'React Native')[0].sections, ['Skills'])
  experience.entries[0].fieldLayout = setFieldEnabled(undefined, 'description', false)
  assert.deepEqual(compareJobTerms(cv, 'offline sync')[0].sections, [])
})

test('suggests actual terms from the job description without duplicating selected terms', () => {
  assert.deepEqual(suggestJobTerms('We are looking for C++, SQL and C# with SQL. Our work uses Java.', 'SQL'), ['C++', 'C#', 'Java'])
})

test('leaves seniority and generic hiring words out of job term suggestions', () => {
  const ad = 'We are hiring a Senior Backend Engineer with Python, Kubernetes, PostgreSQL, Kafka and AWS experience. Python and AWS are essential.'
  assert.deepEqual(suggestJobTerms(ad, ''), ['Python', 'AWS', 'Backend', 'Kubernetes', 'PostgreSQL', 'Kafka'])
})

test('only reports document-specific review findings', () => {
  const cv = createBlank()
  cv.appearance.accent = '#ffffff'
  const fields = reviewDocument(cv).map(finding => finding.field)
  assert.ok(fields.includes('name'))
  assert.ok(fields.includes('accent'))
  assert.ok(fields.includes('add'))
  assert.ok(!fields.includes('url'))
})

test('review points to the visibility control when relevant experience is already present but hidden', () => {
  const cv = createExample()
  const work = cv.sections.find(section => section.kind === 'experience')!
  for (const section of cv.sections) section.visible = false
  assert.ok(reviewDocument(cv).some(finding => finding.sectionId === work.id && finding.field === 'show'))
})

test('custom and removed fields survive backup import and match the visible CV text', () => {
  const cv = createExample()
  cv.personalLayout = setFieldEnabled({ custom: [{ id: 'custom', label: 'Pronouns', type: 'text', value: 'they/them' }] }, 'email', false)
  const work = cv.sections.find(section => section.kind === 'experience')!
  work.fieldLayout = { custom: [{ id: 'projects', label: 'Specialty', type: 'text', value: 'Product analytics' }] }
  work.entries[0].fieldLayout = setFieldEnabled({ custom: [{ id: 'certification', label: 'Key tool', type: 'text', value: 'TypeScript' }] }, 'company', false)
  const migrated = parseBackup(JSON.parse(JSON.stringify(cv)))
  const output = plainText(migrated)
  assert.match(output, /Pronouns: they\/them/)
  assert.match(output, /Specialty: Product analytics/)
  assert.match(output, /Key tool: TypeScript/)
  assert.doesNotMatch(output, /alex\.morgan@example\.com|Harbor Labs/)
  assert.equal(migrated.personal.email, cv.personal.email)
  assert.equal(compareJobTerms(migrated, 'they/them, Harbor Labs')[1].sections.length, 0)
  assert.ok(!reviewDocument(migrated).some(finding => finding.field === 'email'))
  migrated.personalLayout = setFieldEnabled(migrated.personalLayout, 'email', true)
  assert.match(plainText(migrated), /alex\.morgan@example\.com/)
})

test('removed summary text and entry bullets stay out of all rendered section text', () => {
  const cv = createExample()
  const summary = cv.sections.find(section => section.kind === 'summary')!
  summary.fieldLayout = setFieldEnabled({ custom: [{ id: 'line', label: 'Focus', value: 'Design', type: 'text' }] }, 'text', false)
  const entry = cv.sections.find(section => section.kind === 'experience')!.entries[0]
  entry.fieldLayout = setFieldEnabled(undefined, 'description', false)
  const output = plainText(cv)
  assert.match(output, /Summary\nFocus: Design/)
  assert.doesNotMatch(output, /Software engineer with 4 years|Reduced average API response/)
})

test('renamed built-in headings appear in the CV text and survive a backup round trip', () => {
  const cv = createExample()
  const work = cv.sections.find(section => section.kind === 'experience')!
  work.title = 'Work History'
  const restored = parseBackup(JSON.parse(JSON.stringify(cv)))
  const restoredWork = restored.sections.find(section => section.kind === 'experience')!
  assert.equal(restoredWork.title, 'Work History')
  assert.match(plainText(restored), /^Work History\nSoftware Engineer/m)
  assert.equal(compareJobTerms(restored, 'Harbor Labs')[0].sections[0], 'Work History')
  restoredWork.title = '  '
  assert.equal(sectionHeading(restoredWork), 'Experience')
  assert.match(plainText(restored), /^Experience\nSoftware Engineer/m)
})

test('review asks for at least three skills only while the skills section is shown', () => {
  const cv = createExample()
  const skills = cv.sections.find(section => section.kind === 'skills')!
  const flagged = () => reviewDocument(cv).some(finding => finding.sectionId === skills.id && finding.field === 'text')
  assert.ok(!flagged())
  skills.text = 'Python, SQL'
  assert.ok(flagged())
  skills.visible = false
  assert.ok(!flagged())
})

test('review flags an end date before the start date', () => {
  assert.ok(endsBeforeStart('Mar 2023', 'Jan 2023'))
  assert.ok(endsBeforeStart('2021', 'Dec 2019'))
  assert.ok(endsBeforeStart('09/2020', '03/2020'))
  assert.ok(!endsBeforeStart('Mar 2023', 'Present'))
  assert.ok(!endsBeforeStart('Jun 2021', 'Mar 2023'))
  assert.ok(!endsBeforeStart('2023', 'Jan 2023'))
  const cv = createExample()
  const entry = cv.sections.find(section => section.kind === 'experience')!.entries[1]
  assert.ok(!reviewDocument(cv).some(finding => finding.field === 'end'))
  entry.fields.end = 'Jan 2020'
  assert.ok(reviewDocument(cv).some(finding => finding.entryId === entry.id && finding.field === 'end'))
})

test('saved drafts follow updated template margins unless the user chose their own', () => {
  const saved = createBlank()
  saved.appearance = { ...templateAppearance('editorial'), margin: 17 }
  assert.equal(refreshTemplateDefaults(saved).appearance.margin, 12)
  const chosen = { ...saved, appearance: adjustAppearance(saved.appearance, 'margin', 20) }
  assert.equal(refreshTemplateDefaults(chosen).appearance.margin, 20)
  assert.equal(refreshTemplateDefaults(saved).appearance.template, 'editorial')
})

test('prototype backups take the current template margin unless the prototype user changed it', () => {
  assert.equal(createExample().appearance.margin, 11)
  assert.deepEqual(createExample().appearance.overrides, [])
  const custom = createDemo()
  custom.settings.margin = 20
  const restored = parseBackup(custom)
  assert.equal(restored.appearance.margin, 20)
  assert.deepEqual(restored.appearance.overrides, ['margin'])
})
