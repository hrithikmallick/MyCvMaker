export type ProfilePhoto = {
  src: string
  shape: 'round' | 'square'
  x: number
  y: number
  visible: boolean
  zoom?: number
  size?: PhotoSize
}

export type PhotoSize = 'small' | 'medium' | 'large'
export const photoSizes: Record<PhotoSize, string> = { small: '19mm', medium: '23mm', large: '28mm' }
export const maxPhotoZoom = 3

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
  const clamp = (part: unknown, min: number, max: number, fallback: number) => typeof part === 'number' && Number.isFinite(part) ? Math.min(max, Math.max(min, part)) : fallback
  const size = value.size === 'small' || value.size === 'large' ? value.size : 'medium'
  return {
    src: value.src, shape: value.shape === 'square' ? 'square' : 'round', x: clamp(value.x, 0, 100, 50), y: clamp(value.y, 0, 100, 50),
    visible: value.visible !== false, zoom: clamp(value.zoom, 1, maxPhotoZoom, 1), size,
  }
}
