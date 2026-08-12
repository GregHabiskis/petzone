'use client'

import Script from 'next/script'
import { useEffect, useState } from 'react'
import { ANALYTICS_CONSENT_KEY, configureAnalytics, notifyAnalyticsReady } from '@/lib/tracking'
import { AnalyticsPageViews } from './analytics-page-views'

type Consent = 'accepted' | 'rejected' | 'unknown'

export function AnalyticsConsent({
  ga4ID,
  gtmID,
  metaPixelID,
  consentText,
}: {
  ga4ID?: string
  gtmID?: string
  metaPixelID?: string
  consentText?: string
}) {
  const [consent, setConsent] = useState<Consent>('unknown')
  const configured = Boolean(gtmID || ga4ID || metaPixelID)

  useEffect(() => {
    const saved = window.localStorage.getItem(ANALYTICS_CONSENT_KEY)
    if (saved !== 'accepted' && saved !== 'rejected') return
    const frame = window.requestAnimationFrame(() => setConsent(saved))
    return () => window.cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    configureAnalytics(consent === 'accepted' ? { ga4ID, gtmID, metaPixelID } : null)
    return () => configureAnalytics(null)
  }, [consent, ga4ID, gtmID, metaPixelID])

  if (!configured) return null

  function choose(next: Exclude<Consent, 'unknown'>) {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, next)
    setConsent(next)
  }

  return (
    <>
      {consent === 'accepted' && gtmID ? (
        <Script id="petzone-gtm" strategy="afterInteractive" onReady={notifyAnalyticsReady}>{`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmID}');`}</Script>
      ) : null}
      {consent === 'accepted' && !gtmID && ga4ID ? (
        <>
          <Script id="petzone-ga4-loader" src={`https://www.googletagmanager.com/gtag/js?id=${ga4ID}`} strategy="afterInteractive" />
          <Script id="petzone-ga4-init" strategy="afterInteractive" onReady={notifyAnalyticsReady}>{`window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments)};if(!window.__petzoneGa4Initialized){window.gtag('js',new Date());window.gtag('config','${ga4ID}',{anonymize_ip:true,send_page_view:false});window.__petzoneGa4Initialized=true;}`}</Script>
        </>
      ) : null}
      {consent === 'accepted' && !gtmID && metaPixelID ? (
        <Script id="petzone-meta-pixel" strategy="afterInteractive" onReady={notifyAnalyticsReady}>{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=true;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=true;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');if(!window.__petzoneMetaPixelInitialized){fbq('init','${metaPixelID}');window.__petzoneMetaPixelInitialized=true;}`}</Script>
      ) : null}
      {consent === 'accepted' && !gtmID && (ga4ID || metaPixelID) ? <AnalyticsPageViews /> : null}
      {consent === 'unknown' ? (
        <aside className="analytics-consent" role="dialog" aria-label="Analytics preferences">
          <p>{consentText || 'May we use privacy-conscious analytics to understand how Pet Zone is used? No analytics trackers load until you accept.'}</p>
          <div><button type="button" onClick={() => choose('accepted')}>Accept analytics</button><button type="button" onClick={() => choose('rejected')}>Reject analytics</button></div>
        </aside>
      ) : (
        <button className="privacy-settings" type="button" onClick={() => setConsent('unknown')}>Privacy choices</button>
      )}
    </>
  )
}
