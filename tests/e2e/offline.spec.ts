import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'allow' })

test('installs as an app, reopens a draft offline and exports it as DOCX and PDF', async ({ page, context }) => {
  await page.goto('/')
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href)).json())
  expect(manifest).toMatchObject({ short_name: 'MyCvMaker', display: 'standalone' })
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true)

  await page.getByRole('button', { name: 'New CV' }).click()
  await page.getByLabel('Full name', { exact: true }).fill('Offline Tester')
  await expect(page.getByText('Saved locally')).toBeVisible()

  await context.setOffline(true)
  expect(await page.evaluate(() => fetch(`./uncached-${Date.now()}`).then(() => 'online', () => 'offline'))).toBe('offline')
  await page.reload()
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Offline Tester')

  await page.getByRole('button', { name: 'Export', exact: false }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download DOCX' }).click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('Untitled-CV.docx')
  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
  expect(Buffer.concat(chunks).subarray(0, 2).toString()).toBe('PK')

  const pdfPending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click()
  const pdf = await pdfPending
  expect(pdf.suggestedFilename()).toBe('Untitled-CV.pdf')
})
