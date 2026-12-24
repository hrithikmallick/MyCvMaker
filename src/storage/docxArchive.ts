import JSZip from 'jszip'

export class DocxSizeLimit extends Error {}

export async function verifyDocxExpansion(buffer: ArrayBuffer, byteLimit: number) {
  const archive = await JSZip.loadAsync(buffer)
  let expandedBytes = 0
  for (const entry of Object.values(archive.files)) {
    if (entry.dir) continue
    // JSZip documents internalStream, but its ZipObject type only declares async and nodeStream.
    const file = entry as typeof entry & { internalStream(type: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array> }
    const stream = file.internalStream('uint8array')
    await new Promise<void>((resolve, reject) => {
      stream.on('data', chunk => {
        expandedBytes += chunk.byteLength
        if (expandedBytes <= byteLimit) return
        stream.pause()
        reject(new DocxSizeLimit())
      }).on('end', resolve).on('error', reject).resume()
    })
  }
}
