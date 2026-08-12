import type { CollectionConfig } from 'payload'
import { invalidatePopupMediaPublicCache, invalidatePopupMediaPublicCacheAfterDelete } from '@/lib/public-cache-hooks'
import { validatePopupMediaUpload, POPUP_MEDIA_MIME_TYPES } from '@/lib/popup-media'
import { isStaff } from './Users'

export const PopupMedia: CollectionConfig = {
  slug: 'popup-media',
  admin: {
    useAsTitle: 'filename',
    defaultColumns: ['filename', 'mimeType', 'filesize', 'width', 'height', 'createdAt'],
  },
  access: {
    create: isStaff,
    // Public image delivery uses Payload's static-file access path. Document
    // reads remain staff-only so inactive media cannot be enumerated via REST.
    read: ({ req, isReadingStaticFile }) => isReadingStaticFile === true
      || Boolean(req.user?.collection === 'users' && ['admin', 'editor'].includes(String(req.user.role))),
    update: isStaff,
    delete: isStaff,
  },
  hooks: {
    beforeOperation: [validatePopupMediaUpload],
    afterChange: [invalidatePopupMediaPublicCache],
    afterDelete: [invalidatePopupMediaPublicCacheAfterDelete],
  },
  upload: {
    staticDir: 'popup-media',
    filesRequiredOnCreate: true,
    focalPoint: false,
    mimeTypes: [...POPUP_MEDIA_MIME_TYPES],
    adminThumbnail: 'url',
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
      admin: {
        description: 'Describe the promotional image for screen readers.',
      },
    },
    {
      name: 'caption',
      type: 'textarea',
      admin: {
        description: 'Optional internal note. Recommended image: 1080 × 1350 px (4:5). Maximum original file size: 300 KB.',
      },
    },
  ],
}
