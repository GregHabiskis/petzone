import Image from 'next/image'
import Link from 'next/link'
import { normalizeFooterURL } from '@/lib/metadata'
import { CMSRichText } from './cms-rich-text'

type FooterSettings = {
  tagline?: string
  columns: Array<{ heading: string; links: Array<{ label: string; url: string }> }>
  copyright?: string
}

const defaultColumns: FooterSettings['columns'] = [
  { heading: 'Shop', links: [{ label: 'All products', url: '/shop' }, { label: 'Shop by brands', url: '/brands' }, { label: 'Vet Care Center', url: '/vet-care' }, { label: 'Offer Zone', url: '/offer-zone' }] },
  { heading: 'Quick links', links: [{ label: 'About Us', url: '/about' }, { label: 'Track Your Order', url: '/track-order' }, { label: 'Blog', url: '/blog' }] },
  { heading: 'Policies', links: [{ label: 'Return & Refund Policy', url: '/return-and-refund-policy' }, { label: 'Terms & Conditions', url: '/terms-and-conditions' }, { label: 'Privacy Policy', url: '/privacy-policy' }] },
]

export function Footer({ logo, phone, email, content, settings }: { logo?: string; phone?: string; email?: string; content?: unknown; settings?: FooterSettings }) {
  const columns = settings?.columns.length ? settings.columns : defaultColumns
  return <footer className="footer" data-od-id="site-footer"><div className="shell footer-grid">
    <div><div className="footer-logo" data-od-id="footer-logo"><Image src={logo || '/media/petzone-logo.png'} alt="Pet Zone" width={180} height={90} /></div>{settings?.tagline ? <p>{settings.tagline}</p> : content ? <CMSRichText data={content} /> : <p>Everything your pet needs, with friendly help choosing what is right.</p>}<p>{email || 'order@petzone.com.bd'}<br />{phone || '+880 1787-101001'}</p><p className="footer-locations">Shop Location 01: Shop 11, Moylapota Moshjid Market, Khulna 9100<br />Shop Location 02: 233 Model School Road, Gopalganj 8100</p></div>
    {columns.map((column) => <div key={column.heading}><h3>{column.heading}</h3>{column.links.flatMap((link) => {
      const href = normalizeFooterURL(link.url)
      return href ? [<Link href={href} key={`${link.label}:${href}`}>{link.label}</Link>] : []
    })}</div>)}
  </div><div className="shell footer-bottom">{settings?.copyright || '© 2026 Pet Zone Bangladesh. All rights reserved.'}</div></footer>
}
