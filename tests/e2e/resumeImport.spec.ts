import { expect, test, type Page } from '@playwright/test'
import { crc32, deflateRawSync } from 'node:zlib'

const pdfResume = [
  'Taylor Reed', 'Software Engineer', 'taylor@example.com | +1 415 555 0123 | Oakland, CA',
  'SUMMARY', 'Builds reliable web applications.', 'WORK EXPERIENCE', 'Developer at Oak Labs',
  'Jan 2020 - Present', 'Built accessible interfaces.', 'EDUCATION', 'B.S. Computer Science | Bay University | 2019',
  'SKILLS: TypeScript, React, SQL', 'PROJECTS', 'Civic Portal | React', 'https://example.com/portal',
  'CERTIFICATIONS', 'AWS Certified Developer | Amazon Web Services | 2024',
]

function pdf(lines: string[]) {
  return pagedPdf([lines])
}

function pagedPdf(pages: string[][]) {
  const pageReferences = pages.map((_, index) => `${4 + index * 2} 0 R`).join(' ')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageReferences}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  for (const [index, lines] of pages.entries()) {
    const stream = lines.length
      ? `BT /F1 11 Tf 17 TL 52 744 Td ${lines.map((line, i) => `${i ? 'T* ' : ''}(${line.replace(/[\\()]/g, '\\$&')}) Tj`).join('\n')} ET`
      : 'q 200 0 0 200 33 42 cm BI /W 1 /H 1 /CS /RGB /BPC 8 ID\nABC\nEI\nQ'
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`,
      `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    )
  }
  let body = '%PDF-1.4\n'
  const offsets = objects.map((obj, index) => {
    const offset = Buffer.byteLength(body)
    body += `${index + 1} 0 obj\n${obj}\nendobj\n`
    return offset
  })
  const xref = Buffer.byteLength(body)
  const size = objects.length + 1
  return Buffer.from(`${body}xref\n0 ${size}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`)
}

function docx(lines: string[], mainXml?: string) {
  const paragraphs = lines.map(line => `<w:p><w:r><w:t>${line.replace(/[&<>]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]!)}</w:t></w:r></w:p>`).join('')
  const entries = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': mainXml ?? `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr/></w:body></w:document>`,
  }
  const local: Buffer[] = []
  const directory: Buffer[] = []
  let offset = 0
  for (const [key, xml] of Object.entries(entries)) {
    const name = Buffer.from(key)
    const data = Buffer.from(xml)
    const compressed = deflateRawSync(data)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50)
    header.writeUInt16LE(20, 4)
    header.writeUInt16LE(8, 8)
    header.writeUInt32LE(crc32(data), 14)
    header.writeUInt32LE(compressed.length, 18)
    header.writeUInt32LE(data.length, 22)
    header.writeUInt16LE(name.length, 26)
    const info = Buffer.alloc(46)
    info.writeUInt32LE(0x02014b50)
    header.copy(info, 6, 4, 30)
    info.writeUInt32LE(offset, 42)
    directory.push(info, name)
    local.push(header, name, compressed)
    offset += header.length + name.length + compressed.length
  }
  const central = Buffer.concat(directory)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(Object.keys(entries).length, 8)
  end.writeUInt16LE(Object.keys(entries).length, 10)
  end.writeUInt32LE(central.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, central, end])
}

const paper = (page: Page) => page.getByRole('article', { name: 'CV document' })
const openImport = (page: Page) => page.getByRole('button', { name: 'Import resume PDF or DOCX', exact: true }).click()

test('imports a text PDF into a new editable draft without changing an existing CV', async ({ page }) => {
  const outsideRequests: string[] = []
  page.context().on('request', request => { if (!request.url().startsWith('http://127.0.0.1:4173/')) outsideRequests.push(request.url()) })
  await page.goto('/')
  await page.getByRole('button', { name: 'New CV', exact: false }).click()
  await page.getByLabel('CV name', { exact: true }).fill('Existing draft')
  await page.getByLabel('Full name', { exact: true }).fill('Existing person')
  await page.getByRole('button', { name: 'My CVs' }).click()
  await expect(page.getByRole('button', { name: 'Open Existing draft', exact: true })).toBeVisible()

  const file = { name: 'taylor.pdf', mimeType: 'application/pdf', buffer: pdf(pdfResume) }
  await openImport(page)
  await page.getByLabel('Resume file', { exact: true }).setInputFiles(file)
  await expect(page.getByRole('dialog', { name: 'Review imported CV' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Open Taylor Reed', exact: true })).toHaveCount(0)

  await openImport(page)
  await page.getByLabel('Resume file', { exact: true }).setInputFiles(file)
  const review = page.getByRole('dialog', { name: 'Review imported CV' })
  await expect(review.getByLabel('Full name', { exact: true })).toHaveValue('Taylor Reed')
  await expect(review.getByLabel('Email address', { exact: true })).toHaveValue('taylor@example.com')
  await expect(review.getByLabel('Phone number', { exact: true })).toHaveValue('+1 415 555 0123')
  await expect(review.getByRole('textbox', { name: 'Location', exact: true })).toHaveValue('Oakland, CA')
  await review.getByText('Extracted text', { exact: true }).click()
  await expect(review.locator('pre')).toContainText('AWS Certified Developer')
  await review.getByLabel('Full name', { exact: true }).fill('Taylor Reed Reviewed')
  await review.getByRole('button', { name: 'Work experience', exact: true }).click()
  await expect(review.getByLabel('Company', { exact: true })).toHaveValue('Oak Labs')
  await review.getByLabel('Company', { exact: true }).fill('Oak Labs International')
  await review.getByRole('button', { name: 'Create CV draft', exact: true }).click()
  await expect(paper(page)).toContainText('Taylor Reed Reviewed')
  await expect(paper(page)).toContainText('Oak Labs International')
  await expect(paper(page)).toContainText('Builds reliable web applications.')
  await expect(paper(page)).toContainText('Bay University')
  await expect(paper(page)).toContainText('TypeScript, React, SQL')
  await expect(paper(page)).toContainText('Civic Portal')
  await expect(paper(page)).toContainText('AWS Certified Developer')
  await page.reload()
  await expect(paper(page)).toContainText('Taylor Reed Reviewed')
  await page.getByRole('button', { name: 'My CVs' }).click()
  await page.getByRole('button', { name: 'Open Existing draft', exact: true }).click()
  await expect(paper(page)).toContainText('Existing person')
  expect(outsideRequests).toEqual([])
})

test('locks review fields until the imported draft is saved', async ({ page }) => {
  await page.goto('/')
  await openImport(page)
  await page.getByLabel('Resume file').setInputFiles({ name: 'taylor.pdf', mimeType: 'application/pdf', buffer: pdf(pdfResume) })
  const review = page.getByRole('dialog', { name: 'Review imported CV' })
  await review.getByLabel('CV name', { exact: true }).fill('Reviewed CV')
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('resumekit')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      const transaction = database.transaction('drafts', 'readwrite')
      const store = transaction.objectStore('drafts')
      let held = true
      const release = () => { held = false }
      window.addEventListener('release-import-save', release, { once: true })
      transaction.oncomplete = () => database.close()
      transaction.onerror = () => reject(transaction.error)
      // Keep the transaction open until the review's queued save is observable.
      const keepOpen = () => {
        const read = store.get('test-transaction')
        read.onsuccess = () => { if (held) keepOpen() }
      }
      keepOpen()
      resolve()
    }
  }))
  try {
    await review.getByRole('button', { name: 'Create CV draft' }).click()
    await expect(review.getByRole('status')).toHaveText('Saving your CV draft…')
    await expect(review.locator('.import-editor')).toHaveAttribute('inert', '')
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event('release-import-save')))
  }
  await expect(review).toHaveCount(0)
  await expect(page.getByLabel('CV name', { exact: true })).toHaveValue('Reviewed CV')
  await page.reload()
  await expect(page.getByLabel('CV name', { exact: true })).toHaveValue('Reviewed CV')
})

test('extracts a DOCX on mobile and allows filling missing fields before saving', async ({ page }) => {
  const uploads: string[] = []
  page.context().on('request', request => { if (request.method() !== 'GET' || !request.url().startsWith('http://127.0.0.1:4173/')) uploads.push(request.url()) })
  await page.setViewportSize({ width: 375, height: 760 })
  await page.goto('/')
  await openImport(page)
  await page.getByLabel('Resume file', { exact: true }).setInputFiles({
    name: 'priya.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: docx(['Full name: Priya Sharma', 'SUMMARY', 'Product designer with a focus on accessibility.', 'SKILLS', 'Figma, Design Systems', 'CERTIFICATIONS', 'Google UX Design Professional Certificate', 'Google', '2023']),
  })
  const review = page.getByRole('dialog', { name: 'Review imported CV' })
  await expect(review.getByText('Some contact fields were left blank.', { exact: false })).toBeVisible()
  await expect(review.getByLabel('Full name', { exact: true })).toHaveValue('Priya Sharma')
  await review.getByLabel('Email address', { exact: true }).fill('priya@example.com')
  await review.getByRole('button', { name: 'Create CV draft', exact: true }).click()
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(paper(page)).toContainText('priya@example.com')
  await expect(paper(page)).toContainText('Design Systems')
  await expect(paper(page)).toContainText('Google UX Design Professional Certificate')
  expect(uploads).toEqual([])
})

test('handles an unsupported file, image-only PDF, malformed PDF and empty DOCX without saving', async ({ page }) => {
  await page.goto('/')
  await openImport(page)
  const input = page.getByLabel('Resume file', { exact: true })
  const alert = page.getByRole('alert')
  await input.setInputFiles({ name: 'old.doc', mimeType: 'application/msword', buffer: Buffer.from('old') })
  await expect(alert).toContainText('Choose a PDF or DOCX')
  await input.setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: pdf([]) })
  await expect(alert).toContainText('no selectable text')
  await input.setInputFiles({ name: 'bad.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\ncorrupted') })
  await expect(alert).toContainText('This PDF could not be opened')
  await input.setInputFiles({ name: 'blank.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx([]) })
  await expect(alert).toContainText('no readable text')
  await input.setInputFiles({ name: 'damaged.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx([], '<') })
  await expect(alert).toContainText('The DOCX text could not be read')
  await input.setInputFiles({ name: 'long.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx(['Long text '.repeat(18_001)]) })
  await expect(alert).toContainText('contains too much text')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Build your first CV' })).toBeVisible()
})

test('imports a MyCvMaker PDF export with Unicode text and sections in reading order', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open example CV' }).click()
  await page.getByLabel('Full name', { exact: true }).fill('Zoë Rivera')
  await expect(paper(page)).toContainText('Zoë Rivera')
  const rendered = await page.pdf({ preferCSSPageSize: true })
  await page.getByRole('button', { name: 'My CVs' }).click()
  await expect(page.getByRole('heading', { name: 'My CVs', exact: true })).toBeVisible()
  await openImport(page)
  await page.getByLabel('Resume file').setInputFiles({ name: 'export.pdf', mimeType: 'application/pdf', buffer: rendered })
  const review = page.getByRole('dialog', { name: 'Review imported CV' })
  await expect(review.getByLabel('Full name', { exact: true })).toHaveValue('Zoë Rivera')
  await expect(review.getByLabel('Email address', { exact: true })).toHaveValue('alex.morgan@example.com')
  await review.getByText('Extracted text', { exact: true }).click()
  const extracted = await review.locator('pre').innerText()
  expect(extracted).toMatch(/Zoë Rivera[\s\S]*Summary[\s\S]*Experience[\s\S]*Harbor Labs[\s\S]*Education[\s\S]*Skills[\s\S]*Projects/u)
  await review.getByRole('button', { name: 'Work experience', exact: true }).click()
  await expect(review.getByLabel('Company', { exact: true }).first()).toHaveValue('Harbor Labs')
  await expect(review.getByLabel('Company', { exact: true }).nth(1)).toHaveValue('Northstar Solutions')
  await review.getByRole('button', { name: 'Create CV draft' }).click()
  await expect(paper(page)).toContainText('Zoë Rivera')
})

test('reports skipped scan pages, preserves text pages, and enforces the PDF page limit', async ({ page }) => {
  await page.goto('/')
  await openImport(page)
  await page.getByLabel('Resume file').setInputFiles({ name: 'mixed.pdf', mimeType: 'application/pdf', buffer: pagedPdf([pdfResume.slice(0, 9), [], pdfResume.slice(9)]) })
  const review = page.getByRole('dialog', { name: 'Review imported CV' })
  await expect(review.getByText('No usable text was read from PDF page 2.', { exact: false })).toBeVisible()
  await review.getByText('Extracted text', { exact: true }).click()
  await expect(review.locator('pre')).toContainText('Taylor Reed')
  await expect(review.locator('pre')).toContainText('AWS Certified Developer')
  await page.getByLabel('Resume file').setInputFiles({ name: 'too-many.pdf', mimeType: 'application/pdf', buffer: pagedPdf(Array.from({ length: 41 }, () => ['Sample page'])) })
  await expect(page.getByRole('alert')).toContainText('40 pages or fewer')
  await expect(review.getByLabel('Full name', { exact: true })).toHaveValue('Taylor Reed')
  await review.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Build your first CV' })).toBeVisible()
})

test('can cancel while a file is being read and recover by selecting a new file', async ({ page }) => {
  await page.addInitScript(() => {
    const open = File.prototype.arrayBuffer
    Object.defineProperty(File.prototype, 'arrayBuffer', {
      value: async function (this: File) {
        if (this.name === 'delayed.pdf') await new Promise<void>(resolve => window.addEventListener('release-test-import', () => resolve(), { once: true }))
        return open.call(this)
      },
    })
  })
  await page.goto('/')
  await openImport(page)
  await page.getByLabel('Resume file').setInputFiles({ name: 'delayed.pdf', mimeType: 'application/pdf', buffer: pdf(pdfResume) })
  await expect(page.getByRole('status')).toContainText('Reading your resume')
  await expect(page.getByRole('button', { name: 'Choose PDF or DOCX' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Import resume PDF or DOCX', exact: true })).toBeFocused()
  await page.evaluate(() => window.dispatchEvent(new Event('release-test-import')))
  await openImport(page)
  await page.getByLabel('Resume file').setInputFiles({ name: 'working.pdf', mimeType: 'application/pdf', buffer: pdf(pdfResume) })
  const review = page.getByRole('dialog', { name: 'Review imported CV' })
  await expect(review.getByRole('heading', { name: 'working.pdf' })).toBeFocused()
  await expect(review.getByLabel('Full name', { exact: true })).toHaveValue('Taylor Reed')
  await review.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Build your first CV' })).toBeVisible()
})
