import test from 'node:test'
import assert from 'node:assert/strict'
import { parseImportedResume } from '../src/domain/parseImportedResume.ts'
import { parseBackup, plainText } from '../src/domain/resume.ts'
import { DocxSizeLimit, verifyDocxExpansion } from '../src/storage/docxArchive.ts'
import JSZip from 'jszip'

test('parses an all-caps, single-column CV into the existing draft schema', () => {
  const draft = parseImportedResume(`
José Rivera
Software Engineer
jose@example.com | +1 (415) 555-0123 | Oakland, CA
linkedin.com/in/jose-rivera | github.com/jrv
PROFESSIONAL SUMMARY
Builds reliable web services and accessible interfaces.
WORK EXPERIENCE
Software Engineer | North Labs | Oakland, CA
Mar 2022 – Present
• Built reusable components and added regression tests.
Data Analyst at South Labs
2019-2022
- Automated weekly reporting.
EDUCATION
B.S. Computer Science | West University | 2019
TECHNICAL SKILLS: TypeScript, SQL; C++
SELECTED PROJECTS
Civic Portal | React
https://example.com/civic
• Created a public service dashboard.
CERTIFICATIONS
AWS Certified Developer | Amazon Web Services | 2024
`, 'resume.pdf')
  const sections = Object.fromEntries(draft.sections.map(section => [section.kind, section]))
  assert.equal(draft.name, 'José Rivera')
  assert.equal(draft.personal.email, 'jose@example.com')
  assert.equal(draft.personal.phone, '+1 (415) 555-0123')
  assert.equal(draft.personal.location, 'Oakland, CA')
  assert.equal(draft.personal.linkedin, 'https://linkedin.com/in/jose-rivera')
  assert.equal(draft.personal.github, 'https://github.com/jrv')
  assert.equal(draft.personal.headline, 'Software Engineer')
  assert.match(sections.summary.text, /reliable web services/)
  assert.deepEqual(sections.experience.entries.map(entry => [entry.fields.title, entry.fields.company, entry.fields.start, entry.fields.end]), [
    ['Software Engineer', 'North Labs', 'Mar 2022', 'Present'], ['Data Analyst', 'South Labs', '2019', '2022'],
  ])
  assert.deepEqual(sections.experience.entries[1].bullets, ['Automated weekly reporting.'])
  assert.equal(sections.education.entries[0].fields.end, '2019')
  assert.equal(sections.education.entries[0].fields.institution, 'West University')
  assert.equal(sections.skills.text, 'TypeScript\nSQL\nC++')
  assert.equal(sections.projects.entries[0].fields.url, 'https://example.com/civic')
  assert.equal(sections.certifications.entries[0].fields.issuer, 'Amazon Web Services')
  assert.equal(sections.certifications.entries[0].fields.date, '2024')
  assert.equal(plainText(parseBackup(draft)), plainText(draft))
})

test('parses labelled DOCX-style paragraphs, dates and distinct projects without bullet markers', () => {
  const draft = parseImportedResume(`Full name: Priya Sharma

Title: Product Designer

Email: priya@example.com

Professional Experience

Job title: Product Designer

Company: Oak Studio

September 2020 to Current

Designed checkout flows.

Projects

Booking Portal

Built a booking experience.

Design System

Created accessible components.

Certifications and Licenses

Google UX Design Professional Certificate

Google

2023`, 'priya.docx')
  const sections = Object.fromEntries(draft.sections.map(section => [section.kind, section]))
  assert.equal(draft.personal.name, 'Priya Sharma')
  assert.equal(sections.experience.entries.length, 1)
  assert.equal(sections.experience.entries[0].fields.end, 'Current')
  assert.deepEqual(sections.projects.entries.map(entry => entry.fields.title), ['Booking Portal', 'Design System'])
  assert.deepEqual(sections.projects.entries.map(entry => entry.bullets), [['Built a booking experience.'], ['Created accessible components.']])
  assert.equal(sections.certifications.entries.length, 1)
  assert.equal(sections.certifications.entries[0].fields.issuer, 'Google')
  assert.equal(sections.certifications.entries[0].fields.date, '2023')
})

test('leaves uncertain contact fields empty and keeps unclassified text available for review', () => {
  const draft = parseImportedResume('RESUME\nBuilt an internal reporting tool.\nSkills: Excel; SQL\nAwards\nCommunity volunteer award', 'anonymous.DOCX')
  const additional = draft.sections.find(section => section.kind === 'additional')!
  assert.equal(draft.personal.name, '')
  assert.equal(draft.personal.email, '')
  assert.equal(draft.name, 'anonymous')
  assert.equal(additional.visible, false)
  assert.ok(additional.entries[0].bullets.includes('Built an internal reporting tool.'))
  assert.ok(additional.entries[0].bullets.includes('Community volunteer award'))
  assert.doesNotMatch(plainText(draft), /volunteer award/)
})

test('reads a header that puts the name, role, email and location on one line', () => {
  const draft = parseImportedResume('PERSONAL DETAILS\nTaylor Reed | Platform Engineer | taylor@example.com | Oakland, CA\nSkills: React', 'taylor.pdf')
  assert.equal(draft.personal.name, 'Taylor Reed')
  assert.equal(draft.personal.headline, 'Platform Engineer')
  assert.equal(draft.personal.email, 'taylor@example.com')
  assert.equal(draft.personal.location, 'Oakland, CA')
})

test('keeps dated jobs separate when titles and employers occupy separate lines', () => {
  const draft = parseImportedResume(`Jordan Example
jordan@example.com
Experience
Sales Manager
Orchard Software
Jan 2022 - Present
Managed five sales teams.
Account Executive
Birch Services
Jun 2019 - Dec 2021
Exceeded quarterly targets.
Community Liaison
Civic Network
2016 - 2019
- Organized monthly outreach.`, 'jordan.docx')
  const entries = draft.sections.find(section => section.kind === 'experience')!.entries
  assert.deepEqual(entries.map(({ fields, bullets }) => [fields.title, fields.company, fields.start, fields.end, bullets]), [
    ['Sales Manager', 'Orchard Software', 'Jan 2022', 'Present', ['Managed five sales teams.']],
    ['Account Executive', 'Birch Services', 'Jun 2019', 'Dec 2021', ['Exceeded quarterly targets.']],
    ['Community Liaison', 'Civic Network', '2016', '2019', ['Organized monthly outreach.']],
  ])
})

test('maps employer-first experience on separate lines and in a single row', () => {
  const draft = parseImportedResume(`Jordan Example
Professional Experience
Orchard Software Ltd.
Sales Manager
Jan 2022 - Present | London, UK
- Managed five sales teams.
Birch Services
Account Executive
Jun 2019 - Dec 2021
- Exceeded quarterly targets.
Civic Network | Community Manager | 2016 - 2019 | Bristol, UK
- Organized monthly outreach.`, 'jordan.pdf')
  const entries = draft.sections.find(section => section.kind === 'experience')!.entries
  assert.deepEqual(entries.map(({ fields }) => [fields.title, fields.company, fields.location, fields.start]), [
    ['Sales Manager', 'Orchard Software Ltd.', 'London, UK', 'Jan 2022'],
    ['Account Executive', 'Birch Services', '', 'Jun 2019'],
    ['Community Manager', 'Civic Network', 'Bristol, UK', '2016'],
  ])
})

test('enforces the DOCX budget on actual expanded bytes across ZIP entries', async () => {
  const zip = new JSZip()
  zip.file('word/document.xml', 'Resume content '.repeat(100))
  zip.file('word/styles.xml', 'Resume style '.repeat(100))
  const compressed = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
  assert.ok(compressed.byteLength < 2000)
  await verifyDocxExpansion(compressed, 2800)
  await assert.rejects(verifyDocxExpansion(compressed, 2000), DocxSizeLimit)
})

test('rejects unsupported, oversized and mislabelled upload formats before extraction', async () => {
  const { extractResume, maxResumeFileSize } = await import('../src/storage/resumeImport.ts')
  const signal = new AbortController().signal
  await assert.rejects(extractResume(new File(['some text'], 'cv.doc'), signal), /Choose a PDF or DOCX/)
  await assert.rejects(extractResume(new File([], 'cv.pdf'), signal), /empty/)
  await assert.rejects(extractResume(new File([new Uint8Array(maxResumeFileSize + 1)], 'cv.pdf'), signal), /10 MB/)
  await assert.rejects(extractResume(new File(['wrong signature'], 'cv.pdf'), signal), /not a readable PDF/)
  await assert.rejects(extractResume(new File(['wrong signature'], 'cv.docx'), signal), /not a readable DOCX/)
})
