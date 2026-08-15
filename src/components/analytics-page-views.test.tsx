import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  pathname: '/shop',
  searchParams: new URLSearchParams(),
  trackPageView: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  usePathname: () => mocks.pathname,
  useSearchParams: () => mocks.searchParams,
}))
vi.mock('@/lib/tracking', () => ({ trackPageView: mocks.trackPageView }))

import { AnalyticsPageViews } from './analytics-page-views'

describe('AnalyticsPageViews', () => {
  it('tracks initial navigation, query changes, and revisits without a permanent URL set', () => {
    const view = render(<AnalyticsPageViews />)
    expect(mocks.trackPageView).toHaveBeenCalledWith('/shop', '')

    mocks.trackPageView.mockClear()
    mocks.pathname = '/product/example'
    act(() => view.rerender(<AnalyticsPageViews />))
    expect(mocks.trackPageView).toHaveBeenCalledWith('/product/example', '')

    mocks.trackPageView.mockClear()
    mocks.pathname = '/shop'
    mocks.searchParams = new URLSearchParams('q=cat')
    act(() => view.rerender(<AnalyticsPageViews />))
    expect(mocks.trackPageView).toHaveBeenCalledWith('/shop', 'q=cat')

    mocks.trackPageView.mockClear()
    mocks.searchParams = new URLSearchParams()
    act(() => view.rerender(<AnalyticsPageViews />))
    expect(mocks.trackPageView).toHaveBeenCalledWith('/shop', '')
  })

  it('passes the raw route query to the central sanitizer', () => {
    mocks.pathname = '/reset-password'
    mocks.searchParams = new URLSearchParams('token=secret&next=%2Faccount')
    const view = render(<AnalyticsPageViews />)
    expect(mocks.trackPageView).toHaveBeenCalledWith('/reset-password', 'token=secret&next=%2Faccount')
    view.unmount()
  })
})
