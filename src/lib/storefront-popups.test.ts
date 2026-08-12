import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  getPayloadClient: vi.fn(),
}))

vi.mock('./payload-client', () => ({ getPayloadClient: mocks.getPayloadClient }))

import { getStorefrontPopup, mapStorefrontPopup } from './storefront-popups'

const image = { id: 4, url: '/api/popup-media/file/offer.webp', alt: 'Offer' }

describe('storefront popup reader', () => {
  beforeEach(() => {
    mocks.find.mockReset()
    mocks.getPayloadClient.mockReturnValue({ find: mocks.find })
  })

  it('maps only safe media and destination values', () => {
    expect(mapStorefrontPopup({ id: 1, image, openLinkIn: 'new_tab' })).toEqual({
      id: '1',
      image: { url: '/api/popup-media/file/offer.webp', alt: 'Offer' },
      openLinkIn: 'new_tab',
    })
    expect(mapStorefrontPopup({ id: 2, image: { ...image, url: 'https://evil.example/offer.webp' } })).toBeUndefined()
    expect(mapStorefrontPopup({ id: 3, image, destinationURL: 'javascript:alert(1)', openLinkIn: 'same_tab' })).not.toHaveProperty('destinationURL')
  })

  it('queries active matching popups and returns the highest-priority result', async () => {
    mocks.find.mockResolvedValue({
      docs: [
        {
          id: 1,
          active: true,
          displayLocation: 'shop',
          startAt: '2026-01-01T00:00:00.000Z',
          durationType: 'permanent',
          priority: 2,
          createdAt: '2026-01-01T00:00:00.000Z',
          image,
          openLinkIn: 'same_tab',
        },
        {
          id: 2,
          active: true,
          displayLocation: 'shop',
          startAt: '2026-01-01T00:00:00.000Z',
          durationType: 'permanent',
          priority: 5,
          createdAt: '2026-01-01T00:00:00.000Z',
          image: { ...image, alt: 'Priority offer' },
          openLinkIn: 'same_tab',
        },
      ],
    })

    await expect(getStorefrontPopup('/shop')).resolves.toMatchObject({ id: '2', image: { alt: 'Priority offer' } })
    expect(mocks.find).toHaveBeenCalledTimes(1)
    expect(mocks.find.mock.calls[0][0]).toMatchObject({ collection: 'popups', depth: 1, limit: 20, pagination: false })
    expect(mocks.find.mock.calls[0][0].where.and).toEqual(expect.arrayContaining([
      { active: { equals: true } },
      { or: expect.arrayContaining([{ displayLocation: { equals: 'global' } }, { displayLocation: { equals: 'shop' } }]) },
    ]))
  })

  it('does not query excluded routes', async () => {
    await expect(getStorefrontPopup('/checkout')).resolves.toBeNull()
    expect(mocks.find).not.toHaveBeenCalled()
  })
})
