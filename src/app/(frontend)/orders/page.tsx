import Link from 'next/link'
import { LoginForm } from '@/components/auth-forms'
import { CMSPage } from '@/components/cms-page'
import { formatBDT } from '@/lib/commerce'
import { getCurrentUser } from '@/lib/current-user'
import { utilityMetadata } from '@/lib/metadata'

export const metadata = utilityMetadata('Orders')

export const dynamic = 'force-dynamic'

export default async function OrdersPage() {
  const { payload, user } = await getCurrentUser()
  if (!user) return <CMSPage slug="orders" eyebrow="YOUR ORDERS" fallbackTitle="Your orders" requiredSlot="orderHistory" applicationSlots={{ orderHistory: <section className="section shell narrow-form"><LoginForm redirectTo="/orders" /></section> }} />
  const orders = await payload.find({ collection: 'orders', where: { customer: { equals: user.id } }, sort: '-createdAt', limit: 50, overrideAccess: true })
  const history = <section className="section shell">{orders.docs.length ? <div className="order-list">{orders.docs.map((order) => <article className="form-card order-card" key={order.id}><div><p className="eyebrow">{order.orderNumber}</p><h2>{String(order.status).replaceAll('_', ' ')}</h2><p>Payment: {String(order.paymentStatus)} · {String(order.shippingClass)}</p></div><div className="order-total"><strong>{formatBDT(Number(order.total))}</strong><Link className="secondary-button" href="/track-order">Track status</Link></div></article>)}</div> : <div className="empty-state"><h2>No orders yet.</h2><p>Your first authenticated order will appear here.</p><Link className="primary-button" href="/shop">Start shopping</Link></div>}</section>
  return <CMSPage slug="orders" eyebrow="YOUR ORDERS" fallbackTitle="Order history" requiredSlot="orderHistory" applicationSlots={{ orderHistory: history }} />
}
