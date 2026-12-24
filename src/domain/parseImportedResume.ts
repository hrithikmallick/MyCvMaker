import { createBlank, makeEntry, type Entry, type Fields } from './resume.ts'

type Collection = 'experience' | 'education' | 'projects' | 'certifications'
type ImportSection = Collection | 'summary' | 'skills' | 'additional'
type Block = { kind: ImportSection; heading: string; lines: string[] }

const headings: Record<ImportSection, string[]> = {
  summary: ['summary', 'professional summary', 'career summary', 'profile', 'personal profile', 'professional profile', 'about me', 'objective', 'career objective'],
  experience: ['experience', 'work experience', 'professional experience', 'employment experience', 'career experience', 'employment history', 'work history', 'employment', 'internships'],
  education: ['education', 'educational background', 'academic background', 'academic qualifications', 'qualifications', 'education and training'],
  skills: ['skills', 'technical skills', 'technical toolkit', 'skills and tools', 'core skills', 'key skills', 'core competencies', 'competencies', 'technologies'],
  projects: ['projects', 'selected projects', 'personal projects', 'academic projects', 'key projects', 'portfolio projects'],
  certifications: ['certifications', 'certificates', 'professional certifications', 'certifications and licenses', 'licenses and certifications', 'training and certifications', 'certificates and licenses'],
  additional: ['additional information', 'awards', 'achievements', 'volunteer experience', 'volunteering', 'publications', 'languages', 'interests', 'references'],
}
const kindByHeading = new Map(Object.entries(headings).flatMap(([kind, names]) => names.map(name => [name, kind as ImportSection])))
const bulletMarker = /^(?:[•●▪◦‣*–—-]|\d+[.)])\s+/
const separator = /\s*\|\s*|\s*[•·]\s*|\t+| {2,}|\s+[–—]\s+/
const urlPattern = /(?:https?:\/\/|www\.|(?:linkedin\.com\/|github\.com\/))[^\s|<>{}()[\]•]+/gi
const emailPattern = /[A-Z0-9.!#$%&'*+/=?^_\x60{|}~-]+@(?:[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?\.)+[A-Z]{2,}/i
const phonePattern = /(?:^|[\s|:])((?:\+\d{1,3}[ .()-]*)?(?:\(\d{2,4}\)|\d{2,4})[ .-]*\d{2,4}[ .-]*\d{3,6}(?:\s*(?:ext\.?|x)\s*\d{1,6})?)(?=$|[\s|,;])/i
const month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'
const year = '(?:19|20)\\d{2}'
const date = `(?:${month}\\.?\\s+${year}|(?:0?[1-9]|1[0-2])[/.-]${year}|${year})`
const dates = new RegExp(`\\b(${date})\\s*(?:[-–—]|\\bto\\b)\\s*(${date}|present|current|now|ongoing)\\b`, 'i')
const singleDate = new RegExp(`^${date}$`, 'i')
const jobTitle = /\b(?:engineer|developer|designer|analyst|manager|director|specialist|consultant|coordinator|architect|assistant|associate|supervisor|intern|lead|officer|scientist|researcher|accountant|technician|writer)\b/i
const employerName = /\b(?:inc|llc|ltd|limited|corp|corporation|co|company|plc|gmbh|labs|studio|group|software|solutions|services|systems|technologies|university|hospital)\.?$/i
const roleAtEmployer = /\s+(?:at|@)\s+/i
const degree = /\b(?:bachelor|master|doctorate|diploma|associate degree|high school|ph\.?d\.?|mba|b\.?\s?sc\.?|m\.?\s?sc\.?|b\.?\s?tech\.?|m\.?\s?tech\.?|b\.?\s?a\.?|b\.?\s?s\.?|m\.?\s?a\.?|m\.?\s?s\.?)\b/i
const achievement = /^(?:built|created|led|developed|managed|designed|delivered|worked|implemented|improved|reduced|increased|supported|responsible for|collaborated|maintained|organized|launched|automated)\b/i
const city = /^\p{Lu}[\p{L} .'-]{1,40},\s*\p{Lu}[\p{L} .'-]{1,40}(?:,\s*\p{Lu}[\p{L} .'-]{1,35})?$/u

function headingKey(text: string) {
  return text.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
}

function splitDocument(text: string) {
  const header: string[] = []
  const blocks: Block[] = []
  let current: Block | undefined
  for (const raw of text.normalize('NFKC').replace(/\r\n?/g, '\n').replace(/[\u200B\uFEFF]/g, '').split('\n')) {
    const line = raw.trim()
    if (!line || /^(?:page\s+\d+(?:\s+of\s+\d+)?|\d+\s*\/\s*\d+|[-_=]{3,})$/i.test(line)) continue
    const [label, inline] = line.split(/:(.*)/s)
    const kind = kindByHeading.get(headingKey(label))
    if (kind) {
      current = { kind, heading: label.trim(), lines: inline?.trim() ? [inline.trim()] : [] }
      blocks.push(current)
    } else (current?.lines ?? header).push(line)
  }
  return { header, blocks }
}

function normalizedUrl(value: string) {
  const clean = value.replace(/[.,;:!?]+$/, '')
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`
}

function setFirst(fields: Fields, key: string, value: string) {
  if (!fields[key] && value.trim()) fields[key] = value.trim().slice(0, 16000)
}

function readPersonal(header: string[], fields: Fields) {
  const remaining: string[] = []
  const labels: Record<string, string> = { name: 'name', 'full name': 'name', headline: 'headline', title: 'headline', 'professional title': 'headline', location: 'location', address: 'location', email: 'email', phone: 'phone', mobile: 'phone' }
  for (const line of header) {
    if (/^(?:contact(?: details| information)?|personal (?:details|information)|r[eé]sum[eé]|curriculum vitae|cv)\s*:?$/i.test(line)) continue
    const prefix = /^([a-z ]{2,30}):\s*(.+)$/i.exec(line)
    const key = prefix?.[1].toLowerCase() ?? ''
    const label = Object.hasOwn(labels, key) ? labels[key] : ''
    const value = label ? prefix![2] : line
    const address = emailPattern.exec(value)?.[0]
    const phone = phonePattern.exec(value)?.[1]
    const phoneDigits = phone?.replace(/\D/g, '').length ?? 0
    const urls = Array.from(value.matchAll(urlPattern), match => match[0])
    if (address) setFirst(fields, 'email', address)
    if (phone && phoneDigits >= 7 && phoneDigits <= 15 && !dates.test(value)) setFirst(fields, 'phone', phone)
    for (const url of urls) {
      const field = /(?:^|\/|\.)linkedin\.com\//i.test(url) ? 'linkedin' : /(?:^|\/|\.)github\.com\//i.test(url) ? 'github' : 'website'
      setFirst(fields, field, normalizedUrl(url))
    }
    if (label && !['email', 'phone'].includes(label)) {
      const parts = value.split(separator)
      setFirst(fields, label, parts.shift() ?? '')
      if (label === 'name') remaining.push(...parts.filter(part => !emailPattern.test(part) && !phonePattern.test(part) && !part.match(urlPattern)))
      continue
    }
    if (address || phoneDigits || urls.length) {
      const parts = line.split(separator)
      if (parts.length > 1) for (const part of parts.map(item => item.trim())) {
        if (city.test(part)) setFirst(fields, 'location', part)
        else if (!label && part && !emailPattern.test(part) && !phonePattern.test(part) && !part.match(urlPattern)) remaining.push(part)
      }
      continue
    }
    if (label) continue
    if (city.test(line)) { setFirst(fields, 'location', line); continue }
    remaining.push(line)
  }
  if (!fields.name) {
    const first = remaining[0]?.split(separator) ?? []
    const candidate = first[0]?.trim()
    if (candidate && /^[\p{L}\p{M}.'’-]+(?:\s+[\p{L}\p{M}.'’-]+){1,5}$/u.test(candidate)
      && !jobTitle.test(candidate) && !degree.test(candidate) && !achievement.test(candidate)) {
      setFirst(fields, 'name', candidate)
      if (first[1]) setFirst(fields, 'headline', first[1])
      remaining.shift()
    }
  }
  if (!fields.headline && remaining[0] && remaining[0].length <= 100 && jobTitle.test(remaining[0]) && !/[.!?]$/.test(remaining[0]) && !achievement.test(remaining[0])) {
    setFirst(fields, 'headline', remaining.shift()!)
  }
  return remaining
}

const primary = { experience: 'title', education: 'degree', projects: 'title', certifications: 'title' } as const
const secondary = { experience: 'company', education: 'institution', projects: 'role', certifications: 'issuer' } as const
const entryLabels: Record<Collection, Record<string, string>> = {
  experience: { role: 'title', title: 'title', position: 'title', 'job title': 'title', company: 'company', employer: 'company', organization: 'company', location: 'location', start: 'start', end: 'end' },
  education: { degree: 'degree', qualification: 'degree', institution: 'institution', school: 'institution', university: 'institution', location: 'location', start: 'start', end: 'end' },
  projects: { project: 'title', 'project name': 'title', name: 'title', technologies: 'role', stack: 'role', role: 'role', link: 'url', url: 'url' },
  certifications: { certification: 'title', certificate: 'title', name: 'title', issuer: 'issuer', 'issued by': 'issuer', provider: 'issuer', date: 'date', link: 'url', url: 'url' },
}

function entryLabel(kind: Collection, line: string) {
  const match = /^([a-z ]{2,24}):\s*(.+)$/i.exec(line)
  if (!match) return undefined
  const key = match[1].toLowerCase()
  return Object.hasOwn(entryLabels[kind], key) ? { field: entryLabels[kind][key], value: match[2] } : undefined
}

function roleHeading(text: string) {
  return /\b(?:director|head|manager|president|officer|lead)\s+of\b/i.test(text)
    || !employerName.test(text) && (jobTitle.test(text) || /\b(?:executive|president|partner|representative)\b/i.test(text))
}

function undatedHeading(line: string) {
  return line.length <= 120 && !bulletMarker.test(line) && !achievement.test(line) && !dates.test(line)
    && !singleDate.test(line) && !city.test(line) && (!/[.!?]$/.test(line) || employerName.test(line))
}

function startsEntry(kind: Collection, line: string, next: string, afterNext: string, current: Entry) {
  if (!current.fields[primary[kind]]) return false
  const labelled = entryLabel(kind, line)
  if (labelled) return labelled.field === primary[kind]
  const content = line.replace(bulletMarker, '')
  const shortHeader = content.length <= 120 && !achievement.test(content) && (!/[.!?]$/.test(content) || kind === 'experience' && employerName.test(content))
  if (!shortHeader) return false
  if (kind === 'certifications') {
    if (singleDate.test(content) || /^https?:\/\//i.test(content) || /^issued by\b/i.test(content)) return false
    return !!(bulletMarker.test(line) || separator.test(content) || /\bcertif(?:ied|icate|ication)\b/i.test(content) || current.fields.issuer || current.fields.date)
  }
  if (bulletMarker.test(line)) return false
  const row = content.split(separator)
  if (kind === 'experience') {
    if (roleHeading(row[0].split(roleAtEmployer)[0]) && (current.bullets.length || current.fields.company || current.fields.start)) return true
    if (!current.fields.start) return false
    if (row.length > 1 && dates.test(content)) return !dates.test(row[0])
    if (!undatedHeading(content)) return false
    // A new role and employer can precede their dates on two separate lines.
    return !!next && undatedHeading(next) && !separator.test(next) && !roleAtEmployer.test(next)
      && !entryLabel('experience', next) && dates.test(afterNext)
      || !bulletMarker.test(next) && dates.test(next)
  }
  if (kind === 'education') return degree.test(row[0]) && (current.bullets.length > 0 || !!current.fields.institution || !!current.fields.end)
  return row.length > 1 || !!(current.bullets.length && (bulletMarker.test(next) || achievement.test(next) || /^(?:stack|technologies|link|role):/i.test(next) || next.match(urlPattern)))
}

function readEntryLine(kind: Collection, entry: Entry, line: string, next: string) {
  const { fields, bullets } = entry
  const named = entryLabel(kind, line)
  if (named) {
    const link = named.field === 'url' ? named.value.match(urlPattern)?.[0] : undefined
    setFirst(fields, named.field, link ? normalizedUrl(link) : named.value)
    return
  }
  const isBullet = bulletMarker.test(line)
  const value = line.replace(bulletMarker, '').trim()
  if (isBullet && fields[primary[kind]] && kind !== 'certifications') { bullets.push(value); return }
  let detail = value
  if (kind === 'experience' || kind === 'education') {
    const range = dates.exec(detail)
    if (range) {
      setFirst(fields, 'start', range[1]); setFirst(fields, 'end', range[2])
      detail = detail.replace(range[0], '').replace(/^[:|,;\s–—-]+|[:|,;\s–—-]+$/g, '')
    } else if (kind === 'education' && singleDate.test(detail)) { setFirst(fields, 'end', detail); return }
  }
  if (kind === 'projects' || kind === 'certifications') {
    const link = detail.match(urlPattern)?.[0]
    if (link) { setFirst(fields, 'url', normalizedUrl(link)); detail = detail.replace(link, '').trim() }
  }
  if (!detail) return
  const chunks = detail.split(separator).map(part => part.trim()).filter(Boolean)
  if (!fields[primary[kind]]) {
    const inline = chunks[0]?.split(kind === 'experience' ? roleAtEmployer : kind === 'certifications' ? /\s+(?:by|from)\s+/i : /\s+@\s+/)
    if (inline) chunks.splice(0, 1, ...inline)
    if (kind === 'experience' && !fields.company && inline?.length === 1 && !roleHeading(chunks[0])) {
      const following = chunks[1] ?? (next && undatedHeading(next) ? next : '')
      if (following && (roleHeading(following) || employerName.test(chunks[0]) && !employerName.test(following) && !city.test(following))) {
        setFirst(fields, 'company', chunks.shift()!)
      }
    }
    const title = chunks.shift()
    if (!title) return
    const ending = kind === 'education' || kind === 'certifications' ? new RegExp(`(?:\\s|\\()(${date})\\)?$`, 'i').exec(title) : null
    setFirst(fields, primary[kind], ending ? title.slice(0, ending.index).trim() : title)
    if (ending) setFirst(fields, kind === 'education' ? 'end' : 'date', ending[1])
  }
  for (const part of chunks) {
    if ((kind === 'experience' || kind === 'education') && city.test(part)) setFirst(fields, 'location', part)
    else if (kind === 'certifications' && singleDate.test(part)) setFirst(fields, 'date', part)
    else if (kind === 'education' && singleDate.test(part)) setFirst(fields, 'end', part)
    else if (!fields[secondary[kind]] && !achievement.test(part) && part.length <= 115 && !/[.!?]$/.test(part)) setFirst(fields, secondary[kind], part.replace(/^issued by\s+/i, ''))
    else bullets.push(part)
  }
}

export function parseImportedResume(text: string, filename: string) {
  const draft = createBlank()
  const { header, blocks } = splitDocument(text)
  const remainder = readPersonal(header, draft.personal)
  draft.name = (draft.personal.name || filename.replace(/\.(?:pdf|docx)$/i, '').trim() || 'Imported CV').slice(0, 80)
  const summary = draft.sections.find(section => section.kind === 'summary')!
  const skills = draft.sections.find(section => section.kind === 'skills')!
  const additional = draft.sections.find(section => section.kind === 'additional')!
  const unused = [...remainder]
  for (const block of blocks) {
    if (block.kind === 'summary') summary.text = [summary.text, block.lines.join('\n')].filter(Boolean).join('\n\n').slice(0, 16000)
    else if (block.kind === 'skills') {
      const items = [...skills.text.split('\n'), ...block.lines.flatMap(line => line.replace(bulletMarker, '').split(/\s*[,;|•]\s*/))].filter(Boolean)
      skills.text = [...new Set(items)].join('\n').slice(0, 16000)
    } else if (block.kind === 'additional') {
      if (block.lines.length) unused.push(block.heading, ...block.lines)
    } else {
      const kind = block.kind
      const section = draft.sections.find(section => section.kind === kind)!
      let entry: Entry | undefined
      for (const [index, line] of block.lines.entries()) {
        const next = block.lines[index + 1] ?? ''
        if (!entry || startsEntry(kind, line, next, block.lines[index + 2] ?? '', entry)) {
          if (section.entries.length >= 100) { unused.push(...block.lines.slice(index)); break }
          entry = makeEntry(kind)
          section.entries.push(entry)
        }
        readEntryLine(kind, entry, line, next)
      }
      if (kind === 'certifications') for (const item of section.entries) {
        if (item.bullets.length) { unused.push(item.fields.title, ...item.bullets); item.bullets = [] }
      }
    }
  }
  if (unused.length) {
    const entry = makeEntry('additional')
    entry.fields.title = 'Unclassified text from import'
    entry.bullets = unused.slice(0, 1000).map(line => line.slice(0, 16000))
    additional.visible = false
    additional.entries.push(entry)
  }
  return draft
}
