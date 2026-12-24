import { useState } from 'react'
import { plainText, type ResumeDocument } from '../domain/resume'
import { compareJobTerms, reviewDocument, suggestJobTerms, type Finding } from '../domain/review'
import { downloadText } from '../storage/files'
import { Field } from './components'
import type { Edit } from './ContentPanel'

export function ReviewPanel({ draft, goTo }: { draft: ResumeDocument; goTo: (finding: Finding) => void }) {
  const [message, setMessage] = useState('')
  const findings = reviewDocument(draft)
  const text = plainText(draft)
  return <div className="panel-stack">
    <div><h2 className="panel-title">CV review</h2><p className="muted">Formatting and content checks for the sections in your CV.</p></div>
    {findings.length === 0 && <p className="notice">Your CV passed the current checks.</p>}
    {findings.map((finding, index) => <div className="finding" key={`${finding.field}-${index}`}>
      <div><strong>{finding.title}</strong><p>{finding.detail}</p></div><button type="button" className="text-button" aria-label={`Review: ${finding.title}`} onClick={() => goTo(finding)}>Review ↗</button>
    </div>)}
    <section className="settings-card"><h2 className="panel-title">Plain-text preview</h2><pre className="plain-text">{text || 'Your CV is empty.'}</pre>
      <div className="actions"><button type="button" className="button secondary" disabled={!text} onClick={async () => {
        try { await navigator.clipboard.writeText(text); setMessage('Copied to clipboard.') }
        catch { setMessage('Copy the text directly or download the TXT file.') }
      }}>Copy text</button><button type="button" className="button secondary" disabled={!text} onClick={() => downloadText(draft)}>Download TXT</button></div>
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
  return <div className="panel-stack">
    <section className="settings-card panel-stack">
      <h2 className="panel-title">Target job</h2>
      <Field id="job-title" label="Role title" value={job.title} maxLength={120} onChange={value => update('title', value)} />
      <Field id="job-description" label="Job description" type="textarea" value={job.description} onChange={value => update('description', value)} />
      <Field id="job-terms" label="Terms to compare" type="textarea" placeholder="From the job description, add terms separated by commas or new lines" value={job.terms} maxLength={2000} onChange={value => update('terms', value)} />
      {suggestions.length > 0 && <div className="field"><p className="muted">Add terms from the job description</p><div className="actions">
        {suggestions.map(term => <button type="button" className="text-button term-chip" key={term} disabled={job.terms.length + term.length + 1 > 2000}
          onClick={() => update('terms', [job.terms.trim(), term].filter(Boolean).join('\n'))}>＋ {term}</button>)}
      </div></div>}
    </section>
    {matches.length > 0 && <section className="settings-card"><h2 className="panel-title">Keyword comparison</h2>
      <div className="match-list"><h3>Matched</h3>{matches.some(match => match.sections.length) ? <ul>{matches.filter(match => match.sections.length).map(match => <li key={match.term}><strong>{match.term}</strong><span>{match.sections.join(', ')}</span></li>)}</ul> : <p className="muted">None of the selected terms appear in your CV.</p>}
        <h3>Terms to review</h3>{matches.some(match => !match.sections.length) ? <ul>{matches.filter(match => !match.sections.length).map(match => <li key={match.term}>{match.term}</li>)}</ul> : <p className="muted">All selected terms appear in your CV.</p>}
      </div>
    </section>}
  </div>
}
