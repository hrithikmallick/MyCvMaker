import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { createExample, makeEntry, type ResumeDocument } from '../../src/domain/resume'

const showcase = [
  ['Harbor Slate', 'harbor-slate'], ['Porcelain', 'porcelain'], ['Silver Grove', 'silver-grove'],
  ['Marigold', 'marigold'], ['Evergreen', 'evergreen'], ['Blue Crest', 'blue-crest'],
  ['Soft Quartz', 'soft-quartz'], ['Jade Line', 'jade-line'],
] as const

const documentView = (page: Page) => page.getByRole('article', { name: 'CV document', exact: true })

async function importDraft(page: Page, draft: ResumeDocument) {
  await page.goto('/')
  await page.getByLabel('CV backup file').setInputFiles({ name: 'template-demo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(draft)) })
  await expect(documentView(page)).toContainText(draft.personal.name)
}

async function printedText(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click()
  const result = await readFile(await (await pending).path())
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click()
  const task = getDocument({ data: new Uint8Array(result), useSystemFonts: true, verbosity: VerbosityLevel.ERRORS })
  try {
    const pdf = await task.promise
    const first = await pdf.getPage(1)
    const pages: string[] = []
    for (let index = 1; index <= pdf.numPages; index++) {
      const current = await pdf.getPage(index)
      pages.push((await current.getTextContent()).items.flatMap(item => 'str' in item ? [item.str] : []).join(' '))
    }
    return { pages: pdf.numPages, text: pages.join(' '), width: first.view[2], height: first.view[3] }
  } finally { await task.destroy() }
}

test('uses original template previews and renders each new layout with the same live and printable fields', async ({ page }) => {
  const draft = createExample()
  draft.sections.find(section => section.kind === 'languages')!.entries.push({ ...makeEntry('languages'), fields: { title: 'Spanish', level: 'Fluent' } })
  const certs = draft.sections.find(section => section.kind === 'certifications')!
  certs.visible = false
  certs.entries.push({ ...makeEntry('certifications'), fields: { title: 'Hidden credential marker' } })
  await importDraft(page, draft)
  await page.getByRole('tab', { name: 'Design', exact: true }).click()
  const layout = page.getByLabel('Template layout', { exact: true })
  await layout.selectOption('two-column')
  await expect(page.locator('.template-choice')).toHaveCount(4)
  // Thumbnails preview this draft, which has no photo, rather than the fictional sample portrait.
  await expect(page.getByRole('button', { name: 'Harbor Slate', exact: true })).toContainText('Alex Morgan')
  await expect(page.getByRole('button', { name: 'Harbor Slate', exact: true }).locator('img')).toHaveCount(0)
  await layout.selectOption('one-column')
  await expect(page.locator('.template-choice')).toHaveCount(13)
  await layout.selectOption('all')
  await expect(page.locator('.template-choice')).toHaveCount(17)

  for (const [name, id] of showcase) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(documentView(page)).toHaveClass(new RegExp(`paper-${id}`))
    await expect(documentView(page).getByRole('heading', { name: 'Alex Morgan', exact: true })).toHaveCount(1)
    await expect(documentView(page).getByRole('img', { name: 'Profile photo' })).toHaveCount(0)
    await expect(documentView(page)).not.toContainText('Hidden credential marker')
    const pdf = await printedText(page)
    expect(pdf.pages, name).toBe(1)
    expect(pdf.text, name).toContain('Alex Morgan')
    expect(pdf.text, name).toContain('Harbor Labs')
    expect(pdf.text, name).toContain('Spanish')
    expect(pdf.text, name).not.toContain('Hidden credential marker')
  }
  await expect(page.getByRole('status').filter({ hasText: 'Saved locally' })).toBeVisible()
  await page.reload()
  await expect(documentView(page)).toHaveClass(/paper-jade-line/)
})

test('places sections in the right columns and prints long content from both columns', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 })
  const draft = createExample()
  draft.sections.find(section => section.kind === 'summary')!.text = [
    'Left rail opening marker.',
    ...Array.from({ length: 65 }, () => 'Led operations for teams delivering products and improving support for customers.'),
    'Left rail closing marker.',
  ].join('\n')
  const work = draft.sections.find(section => section.kind === 'experience')!
  work.entries[0].bullets = [
    'Main column opening marker.',
    ...Array.from({ length: 80 }, () => 'Improved operations documentation and developed a repeatable process for shipping updates.'),
    'Main column closing marker.',
  ]
  draft.personal.website = 'https://example.com/portfolio'
  await page.goto('/')
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 16; canvas.height = 16
    const ctx = canvas.getContext('2d')!; ctx.fillStyle = '#246b73'; ctx.fillRect(0, 0, 16, 16)
    return canvas.toDataURL('image/jpeg')
  })
  draft.profilePhoto = { src: image, visible: true, shape: 'round', x: 50, y: 50 }
  await page.getByLabel('CV backup file').setInputFiles({ name: 'long-columns.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(draft)) })
  for (const template of ['Harbor Slate', 'Marigold']) {
    await page.getByRole('tab', { name: 'Design', exact: true }).click()
    await page.getByRole('button', { name: template, exact: true }).click()
    if (template === 'Marigold') {
      await page.getByRole('button', { name: 'Style settings', exact: true }).click()
      await page.getByLabel('Paper size', { exact: true }).selectOption('Letter')
    }
    await page.getByRole('button', { name: 'Preview', exact: true }).click()
    const paper = documentView(page)
    await expect(paper.locator('.cv-side')).toContainText('Left rail closing marker')
    await expect(paper.locator('.cv-primary')).toContainText('Main column closing marker')
    await expect(paper.getByRole('img', { name: 'Profile photo' })).toHaveAttribute('src', image)
    await expect(paper.getByRole('link', { name: 'example.com/portfolio' })).toHaveAttribute('href', draft.personal.website)
    const printed = await printedText(page)
    expect(printed.pages, template).toBeGreaterThan(1)
    if (template === 'Marigold') expect([printed.width, printed.height]).toEqual([612, 792])
    for (const label of ['Left rail opening marker.', 'Left rail closing marker.', 'Main column opening marker.', 'Main column closing marker.']) {
      expect(printed.text.replace(/\s+/g, ' '), `${template} ${label}`).toContain(label)
    }
    await page.getByRole('button', { name: 'Edit', exact: true }).click()
  }
  await page.getByRole('tab', { name: 'Content', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Show photo on CV' }).uncheck()
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(documentView(page).getByRole('img', { name: 'Profile photo' })).toHaveCount(0)
})
