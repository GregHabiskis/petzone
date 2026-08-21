import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from 'payload'
import {
  brandPublicTags,
  categoryPublicTags,
  invalidatePublicTags,
  pagePublicTags,
  postPublicTags,
  productPublicTags,
  PUBLIC_CACHE_TAGS,
} from './public-cache'

function slugOf(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined
  const slug = (value as { slug?: unknown }).slug
  return typeof slug === 'string' && slug ? slug : undefined
}

function tagsForSlugs(tagsForSlug: (slug?: string) => string[], ...documents: unknown[]): string[] {
  return documents.flatMap((document) => tagsForSlug(slugOf(document)))
}

export const invalidateProductPublicCache: CollectionAfterChangeHook = ({ doc, previousDoc }) => {
  invalidatePublicTags([
    ...productPublicTags(slugOf(doc)),
    ...productPublicTags(slugOf(previousDoc)),
  ], { expire: 0 })
  return doc
}

export const invalidateProductPublicCacheAfterDelete: CollectionAfterDeleteHook = ({ doc }) => {
  invalidatePublicTags(productPublicTags(slugOf(doc)), { expire: 0 })
  return doc
}

export const invalidateBrandPublicCache: CollectionAfterChangeHook = ({ doc, previousDoc }) => {
  invalidatePublicTags([...brandPublicTags(slugOf(doc)), ...brandPublicTags(slugOf(previousDoc))])
  return doc
}

export const invalidateBrandPublicCacheAfterDelete: CollectionAfterDeleteHook = ({ doc }) => {
  invalidatePublicTags(brandPublicTags(slugOf(doc)))
  return doc
}

export const invalidateCategoryPublicCache: CollectionAfterChangeHook = ({ doc, previousDoc }) => {
  invalidatePublicTags([...categoryPublicTags(slugOf(doc)), ...categoryPublicTags(slugOf(previousDoc))])
  return doc
}

export const invalidateCategoryPublicCacheAfterDelete: CollectionAfterDeleteHook = ({ doc }) => {
  invalidatePublicTags(categoryPublicTags(slugOf(doc)))
  return doc
}

export const invalidatePagePublicCache: CollectionAfterChangeHook = ({ doc, previousDoc }) => {
  invalidatePublicTags(tagsForSlugs(pagePublicTags, doc, previousDoc))
  return doc
}

export const invalidatePagePublicCacheAfterDelete: CollectionAfterDeleteHook = ({ doc }) => {
  invalidatePublicTags(pagePublicTags(slugOf(doc)))
  return doc
}

export const invalidatePostPublicCache: CollectionAfterChangeHook = ({ doc, previousDoc }) => {
  invalidatePublicTags(tagsForSlugs(postPublicTags, doc, previousDoc))
  return doc
}

export const invalidatePostPublicCacheAfterDelete: CollectionAfterDeleteHook = ({ doc }) => {
  invalidatePublicTags(postPublicTags(slugOf(doc)))
  return doc
}

export const invalidateSiteSettingsPublicCache: GlobalAfterChangeHook = ({ doc }) => {
  invalidatePublicTags([PUBLIC_CACHE_TAGS.siteSettings])
  return doc
}

export const invalidateShippingPublicCache: GlobalAfterChangeHook = ({ doc }) => {
  invalidatePublicTags([PUBLIC_CACHE_TAGS.shipping])
  return doc
}

export const invalidatePopupPublicCache: CollectionAfterChangeHook = ({ doc }) => {
  invalidatePublicTags([PUBLIC_CACHE_TAGS.popups], { expire: 0 })
  return doc
}

export const invalidatePopupPublicCacheAfterDelete: CollectionAfterDeleteHook = ({ doc }) => {
  invalidatePublicTags([PUBLIC_CACHE_TAGS.popups], { expire: 0 })
  return doc
}

export const invalidatePopupMediaPublicCache: CollectionAfterChangeHook = ({ doc }) => {
  invalidatePublicTags([PUBLIC_CACHE_TAGS.popups], { expire: 0 })
  return doc
}

export const invalidatePopupMediaPublicCacheAfterDelete: CollectionAfterDeleteHook = ({ doc }) => {
  invalidatePublicTags([PUBLIC_CACHE_TAGS.popups], { expire: 0 })
  return doc
}

export const invalidateMediaPublicCache: CollectionAfterChangeHook = ({ doc }) => {
  invalidatePublicTags(Object.values(PUBLIC_CACHE_TAGS))
  return doc
}

export const invalidateMediaPublicCacheAfterDelete: CollectionAfterDeleteHook = ({ doc }) => {
  invalidatePublicTags(Object.values(PUBLIC_CACHE_TAGS))
  return doc
}
