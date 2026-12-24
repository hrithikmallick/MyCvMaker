import { readPhoto } from '../domain/photo'

const maxInputBytes = 12 * 1024 * 1024
const maxPixels = 48_000_000
const outputEdge = 640

async function imageType(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const starts = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte)
  if (starts(255, 216, 255)) return 'image/jpeg'
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) return 'image/png'
  if (starts(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp'
  throw new Error('Choose a JPEG, PNG, or WebP image.')
}

export async function readPhotoFile(file: File) {
  if (file.size > maxInputBytes) throw new Error('Choose an image of 12 MB or less.')
  const type = await imageType(file)
  const url = URL.createObjectURL(file.slice(0, file.size, type))
  try {
    const image = new Image()
    image.src = url
    try { await image.decode() } catch { throw new Error('This image could not be opened. Try a different file.') }
    const { naturalWidth: width, naturalHeight: height } = image
    if (!width || !height || width * height > maxPixels) throw new Error('Choose an image with fewer than 48 megapixels.')
    const scale = Math.min(1, outputEdge / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('This browser could not prepare the image.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const photo = readPhoto({ src: canvas.toDataURL('image/jpeg', .86) })
    if (!photo) throw new Error('This image could not be prepared. Try a different file.')
    return photo
  } finally { URL.revokeObjectURL(url) }
}
