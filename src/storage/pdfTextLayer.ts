import {
  beginText, endText, PDFHexString, PDFName, setFontAndSize, setTextMatrix,
  setTextRenderingMode, showText, TextRenderingMode, type PDFDocument, type PDFPage, type PDFRef,
} from 'pdf-lib'
import { paperTextNodes, type PdfSlice } from '../render/pdfLayout'

type TextLine = { text: string; left: number; top: number; bottom: number; width: number }

export function readPdfText(paper: HTMLElement): TextLine[] {
  const bounds = paper.getBoundingClientRect()
  const range = document.createRange()
  const lines: TextLine[] = []
  for (const node of paperTextNodes(paper)) {
    const offsets = [0]
    for (const character of node.data) offsets.push(offsets[offsets.length - 1] + character.length)
    const rects = (start: number, end: number) => {
      range.setStart(node, offsets[start])
      range.setEnd(node, offsets[end])
      return Array.from(range.getClientRects())
    }
    const length = offsets.length - 1
    for (let start = 0; start < length;) {
      const top = rects(start, start + 1)[0]?.top
      let end = start + 1
      let max = length
      while (end < max) {
        const next = Math.ceil((end + max) / 2)
        if (rects(start, next).every(rect => rect.top === top)) end = next
        else max = next - 1
      }
      const text = node.data.slice(offsets[start], offsets[end]).replace(/\s+/gu, ' ').trim()
      const boxes = rects(start, end)
      if (text && boxes.length && top !== undefined) {
        const left = Math.min(...boxes.map(box => box.left))
        const right = Math.max(...boxes.map(box => box.right))
        const bottom = Math.max(...boxes.map(box => box.bottom))
        if (right > left) lines.push({ text, left: left - bounds.left, top: top - bounds.top, bottom: bottom - bounds.top, width: right - left })
      }
      start = end
    }
  }
  return lines
}

function unicodeHex(value: string) {
  return value.split('').map(unit => unit.charCodeAt(0).toString(16).padStart(4, '0')).join('')
}

export function makePdfTextLayer(pdf: PDFDocument, lines: TextLine[]) {
  const { context } = pdf
  const characters = [...new Set(lines.flatMap(line => Array.from(line.text)).filter(char => char !== ' '))]
  const characterMap = new Map<string, { font: number; code: string }>()
  // The visual layer already contains the original glyphs. An empty PDF font maps
  // the positioned text back to Unicode, including characters absent in PDF base fonts.
  const glyph = context.register(context.flateStream('500 0 d0'))
  const fonts: PDFRef[] = []
  for (let start = 0; start < characters.length; start += 223) {
    const glyphs = [' ', ...characters.slice(start, start + 223)]
    const mappings = glyphs.map((char, index) => {
      const code = (index + 32).toString(16).padStart(2, '0')
      if (index) characterMap.set(char, { font: fonts.length, code })
      return `<${code}> <${unicodeHex(char)}>`
    })
    const cmap = ['/CIDInit /ProcSet findresource begin', '12 dict begin', 'begincmap',
      '/CIDSystemInfo << /Registry (MyCvMaker) /Ordering (Unicode) /Supplement 0 >> def',
      '/CMapName /CVText def', '/CMapType 2 def', '1 begincodespacerange', '<00> <ff>', 'endcodespacerange']
    for (let index = 0; index < mappings.length; index += 100) {
      const section = mappings.slice(index, index + 100)
      cmap.push(`${section.length} beginbfchar`, ...section, 'endbfchar')
    }
    cmap.push('endcmap', 'CMapName currentdict /CMap defineresource pop', 'end', 'end')
    fonts.push(context.register(context.obj({
      Type: 'Font', Subtype: 'Type3', FontBBox: [0, -200, 500, 800], FontMatrix: [.001, 0, 0, .001, 0, 0],
      CharProcs: { space: glyph, glyph }, FirstChar: 32, LastChar: 31 + glyphs.length, Widths: glyphs.map(() => 500),
      Encoding: { Type: 'Encoding', Differences: [32, PDFName.of('space'), ...glyphs.slice(1).map(() => PDFName.of('glyph'))] },
      Resources: {}, ToUnicode: context.register(context.flateStream(cmap.join('\n'))),
    })))
  }

  return (page: PDFPage, slice: PdfSlice, scale: number) => {
    const names = fonts.map(font => page.node.newFontDictionary('CVText', font))
    for (const line of lines) {
      const middle = (line.top + line.bottom) / 2
      if (middle < slice.start || middle >= slice.end) continue
      const chars = Array.from(line.text)
      const fontSize = Math.max(1, (line.bottom - line.top) * scale)
      const width = line.width * scale / chars.length
      const baseline = page.getHeight() - (slice.top + line.bottom - slice.start) * scale + fontSize * .2
      let index = 0
      while (index < chars.length) {
        const font = characterMap.get(chars[index])?.font ?? 0
        let end = index
        let hex = ''
        while (end < chars.length) {
          const char = characterMap.get(chars[end])
          if (char && char.font !== font) break
          hex += char?.code ?? '20'
          end++
        }
        page.pushOperators(beginText(), setFontAndSize(names[font], fontSize), setTextRenderingMode(TextRenderingMode.Invisible),
          setTextMatrix(width / (fontSize * .5), 0, 0, 1, line.left * scale + index * width, baseline), showText(PDFHexString.of(hex)), endText())
        index = end
      }
    }
  }
}
