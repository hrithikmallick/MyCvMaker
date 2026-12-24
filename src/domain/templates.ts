import { templates as originalTemplates } from '../../dist/core.mjs'
import type { BuiltinKind } from './resume.ts'

type Template = {
  id: string; name: string; description: string; font: string; accent: string;
  fontSize: number; margin: number; gap: number; lineHeight: number;
  layout?: 'sidebar' | 'columns'; sideSections?: readonly BuiltinKind[];
  listSkills?: boolean; samplePortrait?: boolean;
}

// The prototype's templates (dist/core.mjs) keep their own margins; the app uses tighter ones
// so more of the page holds CV content.
const appMargins: Record<string, number> = { classic: 11, modern: 11, editorial: 12, compact: 9, executive: 12, minimal: 13 }

export const templates: Template[] = [
  ...originalTemplates.map(template => ({ ...template, margin: appMargins[template.id] ?? template.margin })),
  { id: 'horizon', name: 'Horizon', description: 'Color band · bold headings', font: 'Arial', accent: '#24469c', fontSize: 10.5, margin: 11, gap: 15, lineHeight: 1.37 },
  { id: 'ledger', name: 'Ledger', description: 'Date rail · compact history', font: 'Calibri', accent: '#284c43', fontSize: 10.5, margin: 11, gap: 12, lineHeight: 1.32 },
  { id: 'studio', name: 'Studio', description: 'Serif titles · boxed sections', font: 'Georgia', accent: '#653452', fontSize: 10, margin: 12, gap: 15, lineHeight: 1.42 },
  { id: 'harbor-slate', name: 'Harbor Slate', description: 'Navy sidebar · serif headings', font: 'Georgia', accent: '#21566a', fontSize: 10, margin: 9, gap: 13, lineHeight: 1.35, layout: 'sidebar', sideSections: ['summary', 'languages', 'additional'], listSkills: true, samplePortrait: true },
  { id: 'porcelain', name: 'Porcelain', description: 'Soft gray portrait header · date rail', font: 'Georgia', accent: '#454b5a', fontSize: 10.5, margin: 11, gap: 13, lineHeight: 1.34, listSkills: true, samplePortrait: true },
  { id: 'silver-grove', name: 'Silver Grove', description: 'Light sidebar · compact skills list', font: 'Georgia', accent: '#53665e', fontSize: 10, margin: 9, gap: 12, lineHeight: 1.36, layout: 'sidebar', sideSections: ['summary', 'skills', 'languages'], listSkills: true, samplePortrait: true },
  { id: 'marigold', name: 'Marigold', description: 'Full-width portrait · amber column rules', font: 'Arial', accent: '#8b4e15', fontSize: 10, margin: 10, gap: 12, lineHeight: 1.32, layout: 'columns', sideSections: ['summary', 'skills', 'languages', 'certifications', 'additional'], listSkills: true, samplePortrait: true },
  { id: 'evergreen', name: 'Evergreen', description: 'Forest sidebar · open serif layout', font: 'Georgia', accent: '#3b6654', fontSize: 10.5, margin: 9, gap: 14, lineHeight: 1.37, layout: 'sidebar', sideSections: ['summary', 'skills', 'languages'], listSkills: true },
  { id: 'blue-crest', name: 'Blue Crest', description: 'Ocean portrait band · aligned dates', font: 'Georgia', accent: '#205d92', fontSize: 10.5, margin: 11, gap: 15, lineHeight: 1.36, listSkills: true, samplePortrait: true },
  { id: 'soft-quartz', name: 'Soft Quartz', description: 'Blush paper · understated typography', font: 'Arial', accent: '#684956', fontSize: 10.5, margin: 12, gap: 13, lineHeight: 1.37, listSkills: true },
  { id: 'jade-line', name: 'Jade Line', description: 'Centered header · teal section rules', font: 'Calibri', accent: '#146454', fontSize: 10.5, margin: 11, gap: 12, lineHeight: 1.33, listSkills: true },
]

export function getTemplate(id: unknown) {
  return templates.find(template => template.id === id) ?? templates[0]
}
