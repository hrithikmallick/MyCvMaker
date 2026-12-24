import JSZip from 'jszip'
import { contactInfo, describeEntry, hasEntry, isTextSection, personalValue, safeURL, sectionHeading, sectionMainText, visibleSections, type ResumeDocument } from '../domain/resume.ts'
import { filledCustomFields, type FieldLayout } from '../domain/fields.ts'

// A single-column, text-only Word document that job portals and ATS parsers read reliably.
// The profile photo and two-column template layouts are intentionally left out.

const main = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const muted = '444D50'

// Drops characters XML 1.0 forbids (control characters, lone surrogates) before escaping.
const escape = (value: string) => value.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
  .replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!)

type RunStyle = { bold?: boolean; color?: string; link?: boolean }

function run(text: string, style: RunStyle = {}) {
  const props = `${style.bold ? '<w:b/>' : ''}${style.color ? `<w:color w:val="${style.color}"/>` : ''}${style.link ? '<w:u w:val="single"/>' : ''}`
  const body = text.split('\n').map(part => `<w:t xml:space="preserve">${escape(part)}</w:t>`).join('<w:br/>')
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${body}</w:r>`
}

function paragraph(runs: string, options: { style?: string; bullet?: boolean; keepNext?: boolean } = {}) {
  const props = `${options.style ? `<w:pStyle w:val="${options.style}"/>` : ''}${options.keepNext ? '<w:keepNext/>' : ''}`
    + (options.bullet ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : '')
  return `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${runs}</w:p>`
}

export async function buildDocx(draft: ResumeDocument): Promise<ArrayBuffer> {
  const style = draft.appearance
  const accent = style.accent.slice(1).toUpperCase()
  const links: string[] = []
  const link = (value: string) => {
    const url = safeURL(value)
    if (!url) return run(value)
    links.push(url)
    return `<w:hyperlink r:id="link${links.length}">${run(value, { color: '1F4FBF', link: true })}</w:hyperlink>`
  }
  const customFields = (layout?: FieldLayout) => filledCustomFields(layout).map(field => paragraph(
    run(`${field.label}: `, { bold: true }) + (field.type === 'url' ? link(field.value.trim()) : run(field.value.trim())),
  ))

  const body: string[] = []
  const name = personalValue(draft, 'name')
  const headline = personalValue(draft, 'headline')
  if (name) body.push(paragraph(run(name), { style: 'Title' }))
  if (headline) body.push(paragraph(run(headline), { style: 'Subtitle' }))
  const contacts = contactInfo(draft)
  if (contacts.length) body.push(paragraph(contacts.map(([key, value], index) => (index ? run(' | ', { color: muted }) : '')
    + (['website', 'linkedin', 'github'].includes(key) ? link(value) : run(value))).join('')))
  body.push(...customFields(draft.personalLayout))

  for (const section of visibleSections(draft)) {
    body.push(paragraph(run(sectionHeading(section)), { style: 'Heading1' }))
    const text = isTextSection(section) ? sectionMainText(section) : ''
    if (text) body.push(...(section.kind === 'skills' ? [text] : text.split(/\n+/)).map(line => paragraph(run(line))))
    body.push(...customFields(section.fieldLayout))
    if (isTextSection(section)) continue
    for (const entry of section.entries.filter(hasEntry)) {
      const { title, meta, date, link: url, bullets } = describeEntry(section.kind, entry)
      if (title) body.push(paragraph(run(title), { style: 'Heading2' }))
      if (meta) body.push(paragraph(run(meta, { color: muted }), { keepNext: true }))
      if (date) body.push(paragraph(run(date, { color: muted }), { keepNext: true }))
      if (url) body.push(paragraph(link(url)))
      body.push(...customFields(entry.fieldLayout))
      body.push(...bullets.map(bullet => paragraph(run(bullet), { bullet: true })))
    }
  }

  const twips = (mm: number) => Math.round(mm * 1440 / 25.4)
  const [width, height] = style.pageSize === 'Letter' ? [12240, 15840] : [11906, 16838]
  const margin = twips(style.margin)
  const size = Math.round(style.fontSize * 2)
  const font = escape(style.font)

  const zip = new JSZip()
  // Office packages hold only parts, so skip the folder entries JSZip adds by default.
  const add = (name: string, data: string) => zip.file(name, data, { createFolders: false })
  add('[Content_Types].xml', `${header}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
    + '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>')
  add('_rels/.rels', `${header}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="${relationships}/officeDocument" Target="word/document.xml"/></Relationships>`)
  add('word/_rels/document.xml.rels', `${header}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="styles" Type="${relationships}/styles" Target="styles.xml"/><Relationship Id="numbering" Type="${relationships}/numbering" Target="numbering.xml"/>`
    + links.map((url, index) => `<Relationship Id="link${index + 1}" Type="${relationships}/hyperlink" Target="${escape(url)}" TargetMode="External"/>`).join('')
    + '</Relationships>')
  add('word/document.xml', `${header}<w:document xmlns:w="${main}" xmlns:r="${relationships}"><w:body>${body.join('')}`
    + `<w:sectPr><w:pgSz w:w="${width}" w:h="${height}"/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`
    + '</w:body></w:document>')
  add('word/styles.xml', `${header}<w:styles xmlns:w="${main}"><w:docDefaults>`
    + `<w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="${font}" w:cs="${font}"/><w:color w:val="202427"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:rPrDefault>`
    + `<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="${Math.round(style.lineHeight * 240)}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
    + `<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:b/><w:color w:val="${accent}"/><w:sz w:val="${size * 2}"/><w:szCs w:val="${size * 2}"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="60" w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="${Math.round(size * 1.08)}"/><w:szCs w:val="${Math.round(size * 1.08)}"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="2" w:color="${accent}"/></w:pBdr><w:spacing w:before="${Math.round(style.gap * 15)}" w:after="100"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="${accent}"/></w:rPr></w:style>`
    + '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="120"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>'
    + '</w:styles>')
  add('word/numbering.xml', `${header}<w:numbering xmlns:w="${main}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/>`
    + '<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr></w:lvl>'
    + '</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>')
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}
