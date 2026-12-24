import { templates as originalTemplates } from '../../dist/core.mjs'

export const templates = [
  ...originalTemplates,
  { id: 'horizon', name: 'Horizon', description: 'Color band · bold headings', font: 'Arial', accent: '#24469c', fontSize: 10.5, margin: 16, gap: 15, lineHeight: 1.37 },
  { id: 'ledger', name: 'Ledger', description: 'Date rail · compact history', font: 'Calibri', accent: '#284c43', fontSize: 10.5, margin: 15, gap: 12, lineHeight: 1.32 },
  { id: 'studio', name: 'Studio', description: 'Serif titles · boxed sections', font: 'Georgia', accent: '#653452', fontSize: 10, margin: 17, gap: 15, lineHeight: 1.42 },
]

export function getTemplate(id: unknown) {
  return templates.find(template => template.id === id) ?? templates[0]
}
