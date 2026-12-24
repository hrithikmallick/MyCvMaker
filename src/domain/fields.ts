export type CustomFieldType = 'text' | 'textarea' | 'url'
export type CustomField = { id: string; label: string; type: CustomFieldType; value: string; hidden?: boolean }
export type FieldLayout = { removed?: string[]; custom?: CustomField[] }

export const maxCustomFields = 24

export function isFieldEnabled(layout: FieldLayout | undefined, key: string) {
  return !layout?.removed?.includes(key)
}

export function setFieldEnabled(layout: FieldLayout | undefined, key: string, enabled: boolean): FieldLayout {
  const removed = (layout?.removed ?? []).filter(item => item !== key)
  if (!enabled) removed.push(key)
  return { ...layout, removed }
}

export function filledCustomFields(layout?: FieldLayout) {
  return (layout?.custom ?? []).filter(field => !field.hidden && field.value.trim())
}

export function customFieldText(layout?: FieldLayout) {
  return filledCustomFields(layout).map(field => `${field.label}: ${field.value.trim()}`)
}
