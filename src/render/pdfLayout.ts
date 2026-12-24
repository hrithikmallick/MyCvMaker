export type PdfPageSize = { width: number; height: number }
export type PdfSlice = { start: number; end: number; top: number }

export function* paperTextNodes(paper: HTMLElement) {
  const walker = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text
    if (text.data.trim()) yield text
  }
}

export function measurePdfPages(paper: HTMLElement, size: PdfPageSize): PdfSlice[] {
  const bounds = paper.getBoundingClientRect()
  const scale = bounds.width / size.width || 1
  const height = bounds.height / scale
  if (height <= size.height + 1) return [{ start: 0, end: size.height, top: 0 }]

  const style = getComputedStyle(paper)
  const paddingTop = parseFloat(style.paddingTop)
  const paddingBottom = parseFloat(style.paddingBottom)
  const contentEnd = height - paddingBottom
  const bands: Array<{ top: number; bottom: number }> = []
  function mark(rect: DOMRect, extra = 0) {
    if (!rect.width || !rect.height) return
    bands.push({ top: (rect.top - bounds.top) / scale, bottom: (rect.bottom - bounds.top) / scale + extra })
  }
  const range = document.createRange()
  for (const text of paperTextNodes(paper)) {
    range.selectNodeContents(text)
    for (const rect of range.getClientRects()) mark(rect)
  }
  for (const block of paper.querySelectorAll('.cv-photo, .cv-section-title, .cv-entry-heading')) {
    const rect = block.getBoundingClientRect()
    if (rect.height / scale < size.height / 2) mark(rect, block.nextElementSibling ? 10 : 0)
  }
  bands.sort((left, right) => right.top - left.top)

  const pages: PdfSlice[] = []
  let start = 0
  while (start < contentEnd) {
    const top = pages.length ? paddingTop : 0
    const capacity = size.height - top - paddingBottom
    const limit = Math.min(contentEnd, start + capacity)
    let end = limit
    if (limit < contentEnd) {
      for (const band of bands) {
        if (band.top < end && band.bottom > end) end = band.top
        if (band.top < start + capacity / 2) break
      }
    }
    // Two columns can have staggered text with no shared gap. Keep progressing in that case.
    if (end <= start + capacity / 2 && limit < contentEnd) end = limit
    pages.push({ start, end, top })
    start = end
  }
  return pages
}
