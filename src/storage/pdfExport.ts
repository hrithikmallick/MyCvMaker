import { PDFDocument, PDFString, rgb } from 'pdf-lib'
import { measurePdfPages, type PdfPageSize } from '../render/pdfLayout'
import { makePdfTextLayer, readPdfText } from './pdfTextLayer'

const pointsPerPixel = .75

export async function buildPdf(source: HTMLElement, size: PdfPageSize, title: string) {
  const staging = document.createElement('div')
  staging.inert = true
  staging.setAttribute('aria-hidden', 'true')
  Object.assign(staging.style, { position: 'fixed', top: '0', left: '0', zIndex: '-1', width: `${size.width}px` })
  const paper = source.cloneNode(true) as HTMLElement
  staging.append(paper)
  document.body.append(staging)
  try {
    const [{ default: capture }] = await Promise.all([
      import('html2canvas-pro'), document.fonts.ready, ...Array.from(paper.querySelectorAll('img'), image => image.decode()),
    ])
    const layout = measurePdfPages(paper, size)
    const pdf = await PDFDocument.create()
    pdf.setTitle(title)
    const textLayer = makePdfTextLayer(pdf, readPdfText(paper))
    const bounds = paper.getBoundingClientRect()
    const links = Array.from(paper.querySelectorAll('a[href]')).flatMap(anchor => {
      const url = (anchor as HTMLAnchorElement).href
      return /^https?:\/\//i.test(url) ? Array.from(anchor.getClientRects(), rect => ({ url, rect })) : []
    })
    for (const slice of layout) {
      const height = slice.end - slice.start
      const canvas = await capture(paper, {
        y: slice.start, width: Math.ceil(size.width), height: Math.ceil(height), scale: 2,
        logging: false, ignoreElements: element => element.id === 'root',
      })
      const pixel = canvas.getContext('2d')?.getImageData(0, 0, 1, 1).data
      const image = await pdf.embedPng(canvas.toDataURL('image/png'))
      canvas.width = canvas.height = 0
      const page = pdf.addPage([size.width * pointsPerPixel, size.height * pointsPerPixel])
      if (pixel) page.drawRectangle({ width: page.getWidth(), height: page.getHeight(), color: rgb(pixel[0] / 255, pixel[1] / 255, pixel[2] / 255) })
      const boxHeight = Math.min(size.height - slice.top, Math.ceil(height)) * pointsPerPixel
      page.drawImage(image, { x: 0, y: page.getHeight() - slice.top * pointsPerPixel - boxHeight, width: page.getWidth(), height: boxHeight })
      textLayer(page, slice, pointsPerPixel)
      for (const { rect, url } of links) {
        const top = Math.max(rect.top - bounds.top, slice.start)
        const bottom = Math.min(rect.bottom - bounds.top, slice.end)
        if (bottom <= top) continue
        const y = (at: number) => page.getHeight() - (at - slice.start + slice.top) * pointsPerPixel
        page.node.addAnnot(pdf.context.register(pdf.context.obj({
          Type: 'Annot', Subtype: 'Link', Border: [0, 0, 0],
          Rect: [(rect.left - bounds.left) * pointsPerPixel, y(bottom), (rect.right - bounds.left) * pointsPerPixel, y(top)],
          A: { S: 'URI', URI: PDFString.of(url) },
        })))
      }
    }
    return await pdf.save({ useObjectStreams: false })
  } finally { staging.remove() }
}
