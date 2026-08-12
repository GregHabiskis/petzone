'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useRef } from 'react'
import { trackPageView } from '@/lib/tracking'

function AnalyticsRouteObserver() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const search = searchParams.toString()
  const navigationKey = `${pathname}?${search}`
  const lastTrackedNavigation = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!pathname || lastTrackedNavigation.current === navigationKey) return
    lastTrackedNavigation.current = navigationKey
    trackPageView(pathname, search)
  }, [navigationKey, pathname, search])

  return null
}

export function AnalyticsPageViews() {
  return <Suspense fallback={null}><AnalyticsRouteObserver /></Suspense>
}
