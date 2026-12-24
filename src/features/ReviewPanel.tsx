import { useEffect, useState } from 'react'
import { plainText, type ResumeDocument } from '../domain/resume'
import { compareJobTerms, reviewDocument, suggestJobTerms, type Finding } from '../domain/review'
import { downloadText } from '../storage/files'
import { Field } from './components'
import type { Edit } from './ContentPanel'

export function ReviewPanel({ draft, goTo }: { draft: ResumeDocument; goTo: (finding: Finding) => void }) {
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  const findings = reviewDocument(draft)
  const text = plainText(draft)
  return <div className="panel-stack">
    <div><h2 className="panel-title">CV review</h2><p className="muted">Formatting and content checks for the sections in your CV.</p></div>
    {findings.length === 0 && <p className="notice success"><span aria-hidden="true">✓ </span>Your CV passed the current checks.</p>}
    {findings.map((finding, index) => <div className="finding" key={`${finding.field}-${index}`}>
      <div><strong>{finding.title}</strong><p>{finding.detail}</p></div><button type="button" className="text-button" aria-label={`Review: ${finding.title}`} onClick={() => goTo(finding)}>Review ↗</button>
    </div>)}
    <section className="settings-card"><h2 className="panel-title">Plain-text preview</h2><pre className="plain-text">{text || 'Your CV is empty.'}</pre>
      <div className="actions"><button type="button" className="button secondary" disabled={!text} onClick={async () => {
        try { await navigator.clipboard.writeText(text); setMessage('Copied to clipboard.'); setCopied(true) }
        catch { setMessage('Copy the text directly or download the TXT file.') }
      }}>{copied ? 'Copied ✓' : 'Copy text'}</button><button type="button" className="button secondary" disabled={!text} onClick={() => downloadText(draft)}>Download TXT</button></div>
      {message && <p className="muted" role="status">{message}</p>}
    </section>
  </div>
}

export function TailorPanel({ draft, edit, onCopy }: { draft: ResumeDocument; edit: Edit; onCopy: () => void }) {
  const job = draft.targetJob
  if (!job) return <section className="settings-card">
    <h2 className="panel-title">Tailor a CV to a job</h2>
    <p className="muted">Create a separate copy to compare your CV with a job description.</p>
    <button type="button" className="button primary" onClick={onCopy}>Create job-specific copy</button>
  </section>
  const matches = compareJobTerms(draft, job.terms)
  const suggestions = suggestJobTerms(job.description, job.terms)
  const update = (key: 'title' | 'description' | 'terms', value: string) => edit(current => ({ ...current, targetJob: { ...job, [key]: value } }), `job-${key}`)
  const matched = matches.filter(match => match.sections.length).length
  const addTerms = (terms: string[]) => {
    const next = [job.terms.trim(), ...terms].filter(Boolean)
    while (next.join('\n').length > 2000) next.pop()
    update('terms', next.join('\n'))
  }
  const removeTerm = (term: string) => update('terms', job.terms.split(/[,\n]/).map(value => value.trim()).filter(value => value && value.toLowerCase() !== term.toLowerCase()).join('\n'))
  return <div className="panel-stack">
    <section className="settings-card panel-stack">
      <h2 className="panel-title">Target job</h2>
      <Field id="job-title" label="Role title" value={job.title} maxLength={120} onChange={value => update('title', value)} />
      <Field id="job-description" label="Job description" type="textarea" value={job.description} onChange={value => update('description', value)} />
      <Field id="job-terms" label="Terms to compare" type="textarea" placeholder="From the job description, add terms separated by commas or new lines" value={job.terms} maxLength={2000} onChange={value => update('terms', value)} />
      {matches.length > 0 && <div className="field"><p className="muted">Selected terms</p><div className="actions term-chips">
        {matches.map(match => <span className={`selected-term${match.sections.length ? ' is-matched' : ''}`} key={match.term}>{match.term}
          <button type="button" aria-label={`Remove term ${match.term}`} onClick={() => removeTerm(match.term)}>×</button></span>)}
      </div></div>}
      {suggestions.length > 0 && <div className="field"><div className="term-heading"><p className="muted">Add terms from the job description</p>
        <button type="button" className="text-button" disabled={job.terms.length >= 2000} onClick={() => addTerms(suggestions)}>Add all</button></div><div className="actions">
        {suggestions.map(term => <button type="button" className="text-button term-chip" key={term} disabled={job.terms.length + term.length + 1 > 2000}
          onClick={() => addTerms([term])}>＋ {term}</button>)}
      </div></div>}
    </section>
    {matches.length > 0 && <section className="settings-card"><h2 className="panel-title">Keyword comparison</h2>
      <p className="match-summary" role="status"><strong>{matched} / {matches.length}</strong> terms found in your CV</p>
      <div className="match-list"><h3>Matched</h3>{matches.some(match => match.sections.length) ? <ul>{matches.filter(match => match.sections.length).map(match => <li key={match.term}><strong>{match.term}</strong><span>{match.sections.join(', ')}</span></li>)}</ul> : <p className="muted">None of the selected terms appear in your CV.</p>}
        <h3>Terms to review</h3>{matches.some(match => !match.sections.length) ? <ul>{matches.filter(match => !match.sections.length).map(match => <li key={match.term}>{match.term}</li>)}</ul> : <p className="muted">All selected terms appear in your CV.</p>}
      </div>
    </section>}
  </div>
}
