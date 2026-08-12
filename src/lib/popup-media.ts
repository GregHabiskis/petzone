import { ValidationError, type CollectionBeforeOperationHook } from 'payload'

export const POPUP_MEDIA_MAX_BYTES = 300 * 1024
export const POPUP_MEDIA_MIME_TYPES = ['image/webp', 'image/avif', 'image/jpeg', 'image/png'] as const

export type PopupUploadFile = {
  name: string
  mimetype: string
  size: number
  truncated?: boolean
}

export function validatePopupMediaFile(file: PopupUploadFile): true | string {
  if (!file || !Number.isFinite(file.size) || file.size < 0 || file.truncated) return 'A popup image file is required and must be complete.'
  if (!POPUP_MEDIA_MIME_TYPES.includes(file.mimetype as typeof POPUP_MEDIA_MIME_TYPES[number])) {
    return 'Popup images must be WebP, AVIF, JPEG, or PNG.'
  }
  if (file.size > POPUP_MEDIA_MAX_BYTES) return 'Popup images must be 300 KB or smaller.'
  return true
}

export const validatePopupMediaUpload: CollectionBeforeOperationHook = ({ operation, req }) => {
  if (operation !== 'create' && operation !== 'update') return
  const file = req.file
  if (!file) return
  const validation = validatePopupMediaFile(file)
  if (validation !== true) {
    throw new ValidationError({
      collection: 'popup-media',
      errors: [{ path: 'file', message: validation }],
      req,
    })
  }
}
