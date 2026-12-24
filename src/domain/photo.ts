export type ProfilePhoto = {
  src: string
  shape: 'round' | 'square'
  x: number
  y: number
  visible: boolean
}

const maxPhotoDataLength = 1_000_000
const jpegPrefix = 'data:image/jpeg;base64,'

export function readPhoto(input: unknown): ProfilePhoto | undefined {
  if (!input || typeof input !== 'object') return undefined
  const value = input as Record<string, unknown>
  if (typeof value.src !== 'string' || value.src.length > maxPhotoDataLength || !value.src.startsWith(`${jpegPrefix}/9j/`)) return undefined
  const data = value.src.slice(jpegPrefix.length)
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data) || data.length % 4 !== 0) return undefined
  const tail = atob(data.slice(-8))
  if (!tail.endsWith('\xff\xd9')) return undefined
  const position = (part: unknown) => typeof part === 'number' && Number.isFinite(part) ? Math.min(100, Math.max(0, part)) : 50
  return { src: value.src, shape: value.shape === 'square' ? 'square' : 'round', x: position(value.x), y: position(value.y), visible: value.visible !== false }
}
