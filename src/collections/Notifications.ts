import type { Access, CollectionConfig } from 'payload'

export const notificationKinds = [
  'order_confirmation',
  'admin_new_order',
  'payment_status',
  'order_status',
  'appointment_request',
] as const

export type NotificationKind = (typeof notificationKinds)[number]

export const notificationStatuses = ['pending', 'processing', 'sent', 'failed', 'suppressed'] as const

export type NotificationStatus = (typeof notificationStatuses)[number]

const notificationRead = ({ req: { user } }: Parameters<Access>[0]): boolean =>
  Boolean(user?.collection === 'users' && ['admin', 'editor'].includes(String(user.role)))

const notificationStaff = ({ req: { user } }: Parameters<Access>[0]): boolean =>
  Boolean(user?.collection === 'users' && ['admin', 'editor'].includes(String(user.role)))

export const Notifications: CollectionConfig = {
  slug: 'notifications',
  admin: {
    useAsTitle: 'eventKey',
    defaultColumns: ['kind', 'status', 'recipient', 'attempts', 'lastAttemptAt'],
    group: 'System',
  },
  access: {
    admin: notificationStaff,
    create: () => false,
    read: notificationRead,
    update: () => false,
    delete: () => false,
  },
  fields: [
    { name: 'eventKey', type: 'text', required: true, unique: true, index: true, admin: { readOnly: true } },
    { name: 'kind', type: 'select', options: [...notificationKinds], required: true, index: true, admin: { readOnly: true } },
    { name: 'channel', type: 'select', options: ['email'], defaultValue: 'email', required: true, admin: { readOnly: true } },
    { name: 'templateKey', type: 'text', required: true, admin: { readOnly: true } },
    { name: 'policy', type: 'select', options: ['transactional'], defaultValue: 'transactional', required: true, admin: { readOnly: true } },
    { name: 'status', type: 'select', options: [...notificationStatuses], defaultValue: 'pending', required: true, index: true, admin: { readOnly: true } },
    { name: 'suppressionReason', type: 'text', admin: { readOnly: true } },
    { name: 'customer', type: 'relationship', relationTo: 'customers', index: true, admin: { readOnly: true } },
    { name: 'order', type: 'relationship', relationTo: 'orders', index: true, admin: { readOnly: true } },
    { name: 'orderEvent', type: 'relationship', relationTo: 'order-events', index: true, admin: { readOnly: true } },
    { name: 'recipient', type: 'email', required: true, admin: { readOnly: true } },
    { name: 'replyTo', type: 'email', admin: { readOnly: true } },
    { name: 'subject', type: 'text', required: true, admin: { readOnly: true } },
    { name: 'payload', type: 'json', required: true, admin: { readOnly: true } },
    { name: 'attempts', type: 'number', defaultValue: 0, min: 0, required: true, admin: { readOnly: true } },
    { name: 'lastAttemptAt', type: 'date', admin: { readOnly: true } },
    { name: 'sentAt', type: 'date', admin: { readOnly: true } },
    { name: 'nextAttemptAt', type: 'date', admin: { readOnly: true } },
    { name: 'providerMessageId', type: 'text', admin: { readOnly: true } },
    { name: 'errorCode', type: 'text', admin: { readOnly: true } },
  ],
}
