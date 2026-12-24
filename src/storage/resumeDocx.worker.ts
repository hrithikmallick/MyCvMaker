import mammoth from 'mammoth'
import { DocxSizeLimit, verifyDocxExpansion } from './docxArchive'
import type { DocxRequest, DocxResponse } from './resumeImport'

self.addEventListener('message', async ({ data }: MessageEvent<DocxRequest>) => {
  let response: DocxResponse
  try {
    // Stream and count expanded bytes before Mammoth loads the XML files into memory.
    await verifyDocxExpansion(data.buffer, data.byteLimit)
    const { value, messages } = await mammoth.extractRawText({ arrayBuffer: data.buffer })
    const notices = messages.length ? ['Some DOCX formatting or content could not be read. Check the extracted text against the original.'] : []
    response = { result: { text: value, notices } }
  } catch (error) {
    response = { error: error instanceof DocxSizeLimit ? 'size' : 'read' }
  }
  self.postMessage(response)
})
