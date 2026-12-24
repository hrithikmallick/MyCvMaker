import test from 'node:test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import mammoth from 'mammoth'
import { createExample } from '../src/domain/resume.ts'
import { parseImportedResume } from '../src/domain/parseImportedResume.ts'
import { buildDocx } from '../src/storage/docxExport.ts'

test('exports a Word document that reads back with the same headings, details and bullets', async () => {
  const cv = createExample()
  const work = cv.sections.find(section => section.kind === 'experience')!
  work.title = 'Work History'
  work.entries[0].bullets.push('Led R&D for <legacy> "billing" APIs\u0007')
  cv.personalLayout = { custom: [{ id: 'site', label: 'Portfolio', type: 'url', value: 'example.com/work?a=1&b=2' }] }
  cv.appearance.pageSize = 'Letter'

  const file = await buildDocx(cv)
  const { value: text } = await mammoth.extractRawText({ buffer: Buffer.from(file) })
  for (const expected of ['Alex Morgan', 'Software Engineer', 'alex.morgan@example.com', 'Work History', 'Harbor Labs | Austin, TX', 'Apr 2023 – Present',
    'Reduced average API response time by 30% through caching and database optimization.', 'Led R&D for <legacy> "billing" APIs', 'Portfolio: example.com/work?a=1&b=2']) {
    assert.ok(text.includes(expected), `missing ${expected}`)
  }
  assert.ok(!text.includes('\u0007'))

  const zip = await JSZip.loadAsync(file)
  const document = await zip.file('word/document.xml')!.async('string')
  const links = await zip.file('word/_rels/document.xml.rels')!.async('string')
  assert.match(document, /<w:pgSz w:w="12240" w:h="15840"\/>/)
  assert.match(links, /Target="https:\/\/example\.com\/work\?a=1&amp;b=2" TargetMode="External"/)
  assert.match(links, /Target="https:\/\/linkedin\.com\/in\/example-profile" TargetMode="External"/)

  const imported = parseImportedResume(text, 'export.docx')
  assert.equal(imported.personal.name, 'Alex Morgan')
  assert.equal(imported.personal.email, 'alex.morgan@example.com')
  assert.deepEqual(imported.sections.find(section => section.kind === 'experience')!.entries.map(entry => entry.fields.company), ['Harbor Labs', 'Northstar Solutions'])
})
