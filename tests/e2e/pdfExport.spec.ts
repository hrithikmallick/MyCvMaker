import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

test('downloads the photo example with the preview colors and keeps the original example photo-free', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open photo example', exact: true }).click()
  const paper = page.getByRole('article', { name: 'CV document' })
  await expect(paper).toHaveClass(/paper-blue-crest/)
  await expect(paper.getByRole('heading', { name: 'Maya Rahman' })).toBeVisible()
  await expect(page.getByText('Saved locally')).toBeVisible()
  await page.reload()
  const photo = paper.getByRole('img', { name: 'Profile photo' })
  await expect(photo).toBeVisible()

  await page.getByRole('button', { name: 'Design', exact: true }).click()
  await page.getByRole('button', { name: 'Soft Quartz', exact: true }).click()
  await expect(paper).toHaveCSS('background-color', 'rgb(252, 247, 248)')
  const paperRect = (await paper.boundingBox())!
  const photoRect = (await photo.boundingBox())!
  const photoImage = (await photo.screenshot()).toString('base64')
  const expectedPhotoPixel = await page.evaluate(async png => {
    const img = new Image()
    img.src = `data:image/png;base64,${png}`
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const context = canvas.getContext('2d')!
    context.drawImage(img, 0, 0)
    return [...context.getImageData(Math.floor(img.width / 2), Math.floor(img.height / 2), 1, 1).data]
  }, photoImage)

  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('Photo-example-CV.pdf')
  const pdf = getDocument({ data: new Uint8Array(await readFile(await download.path())) })
  try {
    const document = await pdf.promise
    expect(document.numPages).toBe(1)
    const first = await document.getPage(1)
    const viewport = first.getViewport({ scale: 4 / 3 })
    const factory = document.canvasFactory as { create: (width: number, height: number) => { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } }
    const { canvas, context } = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height))
    await first.render({ canvas, canvasContext: context, viewport }).promise
    expect([...context.getImageData(4, 4, 1, 1).data]).toEqual([252, 247, 248, 255])
    const photoX = (photoRect.x - paperRect.x + photoRect.width / 2) * viewport.width / paperRect.width
    const photoY = (photoRect.y - paperRect.y + photoRect.height / 2) * viewport.height / paperRect.height
    const pdfPhotoPixel = [...context.getImageData(photoX, photoY, 1, 1).data]
    expect(pdfPhotoPixel.slice(0, 3).map((channel, index) => Math.abs(channel - expectedPhotoPixel[index])).reduce((a, b) => a + b)).toBeLessThan(70)
    expect((await first.getTextContent()).items.map(item => 'str' in item ? item.str : '').join(' ')).toContain('Maya Rahman')
  } finally { await pdf.destroy() }

  await page.getByRole('button', { name: 'Close dialog', exact: true }).click()
  await page.getByRole('button', { name: 'My CVs', exact: true }).click()
  await page.getByRole('button', { name: 'Open example CV', exact: true }).click()
  await expect(paper.getByRole('heading', { name: 'Alex Morgan' })).toBeVisible()
  await expect(paper.getByRole('img', { name: 'Profile photo' })).toHaveCount(0)
})
