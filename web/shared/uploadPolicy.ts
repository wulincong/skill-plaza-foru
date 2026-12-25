// A scheduling import can contain seven required tables plus blocks and weights.
export const MAX_UPLOADS = 10
export const MAX_ATTACHMENT_BYTES = 6 * 1024 * 1024
export const MAX_BATCH_BYTES = 12 * 1024 * 1024
export const UPLOAD_EXTENSIONS = [
  '.pdf',
  '.json',
  '.docx',
  '.doc',
  '.md',
  '.txt',
  '.csv',
  '.xlsx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]
export const UPLOAD_ACCEPT = UPLOAD_EXTENSIONS.join(',')
