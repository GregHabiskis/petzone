import { formatBDT } from './commerce'
import { absoluteURL, emailLayout, escapeHTML, safeEmail, textToHTML } from './email-html'

export type OrderEmailItem = {
  productName: string
  variant?: string | null
  quantity: number
  unitPrice: number
}

export type OrderEmailData = {
  id?: number | string | null
  orderNumber: string
  firstName?: string | null
  lastName?: string | null
  email?: string | null
  items: OrderEmailItem[]
  subtotal: number
  couponDiscount: number
  shippingCost: number
  bkashFee: number
  total: number
  paymentMethod: string
  paymentStatus: string
  status: string
  reason?: string | null
  note?: string | null
}

function customerName(data: OrderEmailData): string {
  return [data.firstName, data.lastName].filter(Boolean).join(' ').trim() || 'Customer'
}

function orderRows(items: OrderEmailItem[]): string {
  return items.map((item) => `<tr><td style="padding:9px 0;border-bottom:1px solid #eee">${escapeHTML(item.productName)}${item.variant ? `<br><small>${escapeHTML(item.variant)}</small>` : ''}</td><td style="padding:9px 0;border-bottom:1px solid #eee;text-align:center">${item.quantity}</td><td style="padding:9px 0;border-bottom:1px solid #eee;text-align:right">${escapeHTML(formatBDT(item.unitPrice * item.quantity))}</td></tr>`).join('')
}

function orderSummary(data: OrderEmailData): string {
  return `<table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr><th style="text-align:left;padding-bottom:8px">Item</th><th style="text-align:center;padding-bottom:8px">Qty</th><th style="text-align:right;padding-bottom:8px">Amount</th></tr></thead><tbody>${orderRows(data.items)}</tbody><tfoot><tr><td colspan="2" style="padding-top:12px">Subtotal</td><td style="padding-top:12px;text-align:right">${escapeHTML(formatBDT(data.subtotal))}</td></tr>${data.couponDiscount ? `<tr><td colspan="2">Discount</td><td style="text-align:right">-${escapeHTML(formatBDT(data.couponDiscount))}</td></tr>` : ''}<tr><td colspan="2">Shipping</td><td style="text-align:right">${escapeHTML(formatBDT(data.shippingCost))}</td></tr>${data.bkashFee ? `<tr><td colspan="2">bKash fee</td><td style="text-align:right">${escapeHTML(formatBDT(data.bkashFee))}</td></tr>` : ''}<tr><td colspan="2" style="font-weight:700;padding-top:10px">Total</td><td style="text-align:right;font-weight:700;padding-top:10px">${escapeHTML(formatBDT(data.total))}</td></tr></tfoot></table>`
}

function orderPlainText(data: OrderEmailData): string {
  return [`Order ${data.orderNumber}`, `Customer: ${customerName(data)}`, '', ...data.items.map((item) => `${item.productName}${item.variant ? ` (${item.variant})` : ''} x${item.quantity}: ${formatBDT(item.unitPrice * item.quantity)}`), '', `Subtotal: ${formatBDT(data.subtotal)}`, `Discount: ${formatBDT(data.couponDiscount)}`, `Shipping: ${formatBDT(data.shippingCost)}`, `bKash fee: ${formatBDT(data.bkashFee)}`, `Total: ${formatBDT(data.total)}`, `Payment: ${data.paymentMethod} (${data.paymentStatus})`, `Status: ${data.status}`].join('\n')
}

export function orderConfirmationEmail(data: OrderEmailData) {
  const text = `Thank you, ${customerName(data)}.\n\nWe received order ${data.orderNumber}.\n\n${orderPlainText(data)}\n\nView your account: ${absoluteURL('/orders')}`
  return emailLayout(`Order ${data.orderNumber} received`, `<p>Thank you, ${escapeHTML(customerName(data))}. We received your order and our team will review it shortly.</p>${orderSummary(data)}<p style="margin-top:24px"><a href="${escapeHTML(absoluteURL('/orders'))}" style="display:inline-block;background:#ee5f27;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700">View your orders</a></p>`, text)
}

export function adminOrderEmail(data: OrderEmailData) {
  const adminOrderURL = data.id === undefined || data.id === null
    ? absoluteURL('/admin/collections/orders')
    : absoluteURL(`/admin/collections/orders/${encodeURIComponent(String(data.id))}`)
  return emailLayout(`New order ${data.orderNumber}`, `<p>A new authenticated order has been received from <strong>${escapeHTML(customerName(data))}</strong>.</p>${orderSummary(data)}<p>Customer email: ${escapeHTML(safeEmail(data.email) || 'Not provided')}<br>Payment: ${escapeHTML(data.paymentMethod)} (${escapeHTML(data.paymentStatus)})</p><p><a href="${escapeHTML(adminOrderURL)}" style="display:inline-block;background:#ee5f27;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700">Open Payload Admin</a></p>`, orderPlainText(data))
}

export function orderStatusEmail(data: OrderEmailData) {
  const status = data.status.replaceAll('_', ' ')
  const text = `Hello ${customerName(data)},\n\nYour order ${data.orderNumber} is now ${status}.\n\n${data.reason ? `Note: ${data.reason}\n\n` : ''}Track your order: ${absoluteURL('/track-order')}`
  return emailLayout(`Order ${data.orderNumber}: ${status}`, `<p>Hello ${escapeHTML(customerName(data))},</p><p>Your order <strong>${escapeHTML(data.orderNumber)}</strong> is now <strong>${escapeHTML(status)}</strong>.</p>${data.reason ? `<p>${textToHTML(data.reason)}</p>` : ''}<p><a href="${escapeHTML(absoluteURL('/track-order'))}" style="display:inline-block;background:#ee5f27;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700">Track your order</a></p>`, text)
}

export function paymentStatusEmail(data: OrderEmailData) {
  const paymentStatus = data.paymentStatus.replaceAll('_', ' ')
  const text = `Hello ${customerName(data)},\n\nPayment for order ${data.orderNumber} is ${paymentStatus}.\n\n${data.reason ? `Reason: ${data.reason}\n\n` : ''}View your orders: ${absoluteURL('/orders')}`
  return emailLayout(`Payment for ${data.orderNumber}: ${paymentStatus}`, `<p>Hello ${escapeHTML(customerName(data))},</p><p>Payment for order <strong>${escapeHTML(data.orderNumber)}</strong> is now <strong>${escapeHTML(paymentStatus)}</strong>.</p>${data.reason ? `<p>${textToHTML(data.reason)}</p>` : ''}<p><a href="${escapeHTML(absoluteURL('/orders'))}" style="display:inline-block;background:#ee5f27;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700">View your orders</a></p>`, text)
}

export function appointmentNotificationEmail(data: { ownerName: string; contact: string; petName: string; petType: string; age?: string | null; petWeight?: string | null; reason: string }) {
  const lines = [`Owner: ${data.ownerName}`, `Contact: ${data.contact}`, `Pet: ${data.petName} (${data.petType})`, data.age ? `Age: ${data.age}` : '', data.petWeight ? `Weight: ${data.petWeight}` : '', `Reason: ${data.reason}`].filter(Boolean)
  return emailLayout('New vet appointment request', `<p>A customer submitted a new appointment request.</p><p>${lines.map(textToHTML).join('<br>')}</p>`, lines.join('\n'))
}

export function forgotPasswordEmail(data: { firstName?: string | null; resetURL: string }) {
  const name = data.firstName || 'Customer'
  return emailLayout('Reset your Pet Zone password', `<p>Hello ${escapeHTML(name)},</p><p>We received a request to reset your Pet Zone password. This link expires soon and can only be used once.</p><p><a href="${escapeHTML(data.resetURL)}" style="display:inline-block;background:#ee5f27;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700">Reset password</a></p><p>If you did not request this, you can safely ignore this email.</p>`, `Hello ${name},\n\nReset your password: ${data.resetURL}\n\nIf you did not request this, ignore this email.`)
}

export function verificationEmail(data: { firstName?: string | null; verificationURL: string }) {
  const name = data.firstName || 'Customer'
  return emailLayout('Verify your Pet Zone email', `<p>Hello ${escapeHTML(name)},</p><p>Confirm your email address to secure your Pet Zone account.</p><p><a href="${escapeHTML(data.verificationURL)}" style="display:inline-block;background:#ee5f27;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700">Verify email</a></p>`, `Hello ${name},\n\nVerify your email: ${data.verificationURL}`)
}
