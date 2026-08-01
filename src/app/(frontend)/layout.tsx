import type { Metadata } from 'next'
import { Plus_Jakarta_Sans, Noto_Sans_Bengali } from 'next/font/google'
import { AnalyticsConsent } from '@/components/analytics-consent'
import { Footer } from '@/components/footer'
import { GlobalActions } from '@/components/global-actions'
import { Header } from '@/components/header'
import { StoreProvider } from '@/components/store-provider'
import { siteSettingsMetadata } from '@/lib/metadata'
import { getStorefrontSearchProducts } from '@/lib/storefront-products'
import { getStorefrontSettings } from '@/lib/storefront-settings'
import '../globals.css'

export const dynamic = 'force-dynamic'

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-ui' })
const bengali = Noto_Sans_Bengali({ subsets: ['bengali'], variable: '--font-bn' })

export async function generateMetadata(): Promise<Metadata> {
  return siteSettingsMetadata(await getStorefrontSettings())
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [searchProducts, settings] = await Promise.all([getStorefrontSearchProducts(), getStorefrontSettings()])
  return <html lang="en" className={`${jakarta.variable} ${bengali.variable}`} suppressHydrationWarning><body><StoreProvider><Header products={searchProducts} announcement={settings.announcement} logo={settings.logo} /><main>{children}</main><Footer logo={settings.logo} phone={settings.contact.phone} email={settings.contact.email} content={settings.footer} settings={settings.footerSettings} /><GlobalActions whatsapp={settings.contact.whatsapp} /><AnalyticsConsent {...settings.analytics} /></StoreProvider></body></html>
}
