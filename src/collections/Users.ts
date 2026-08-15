import type { Access, CollectionConfig, FieldAccess } from 'payload'

const isAdminUser = (user: Parameters<Access>[0]['req']['user']): boolean =>
  Boolean(user?.collection === 'users' && user.role === 'admin')

export const isStaff = ({ req: { user } }: Parameters<Access>[0]): boolean =>
  Boolean(user?.collection === 'users' && ['admin', 'editor'].includes(String(user.role)))

export const isAdmin = ({ req: { user } }: Parameters<Access>[0]): boolean =>
  isAdminUser(user)
// Only admins may grant or change roles; editors must never self-promote.
const isAdminField: FieldAccess = ({ req: { user } }) =>
  isAdminUser(user)

export const Users: CollectionConfig = {
  slug: 'users',
  auth: {
    cookies: { sameSite: 'Lax', secure: process.env.NODE_ENV === 'production' },
    loginWithUsername: { allowEmailLogin: true, requireEmail: false, requireUsername: true },
    forgotPassword: {
      // Payload 3.86 exposes only generateEmailHTML for native auth mail. The
      // template text output is retained for the shared email contract, but is
      // not consumed by this native auth callback.
      generateEmailHTML: async (args) => {
        const { token, user } = args || {}
        const { forgotPasswordEmail } = await import('@/lib/email-templates')
        const { absoluteURL } = await import('@/lib/email-html')
        return forgotPasswordEmail({ firstName: typeof user?.username === 'string' ? user.username : undefined, resetURL: absoluteURL(`/admin/reset/${encodeURIComponent(token || '')}`) }).html
      },
      generateEmailSubject: () => 'Reset your Pet Zone password',
    },
  },
  admin: { useAsTitle: 'username', defaultColumns: ['username', 'email', 'role'] },
  access: {
    admin: isStaff,
    create: isStaff,
    read: ({ req: { user } }) => user?.collection === 'users' && (user.role === 'admin' || { id: { equals: user.id } }),
    update: ({ req: { user } }) => user?.collection === 'users' && (user.role === 'admin' || { id: { equals: user.id } }),
    delete: isAdmin,
  },
  fields: [
    {
      name: 'role',
      type: 'select',
      defaultValue: 'editor',
      options: ['admin', 'editor'],
      required: true,
      access: { create: isAdminField, update: isAdminField },
    },
  ],
}

const ownCustomer: Access = ({ req: { user } }) => {
  if (user?.collection === 'users' && ['admin', 'editor'].includes(String(user.role))) return true
  return user?.collection === 'customers' ? { id: { equals: user.id } } : false
}

export const Customers: CollectionConfig = {
  slug: 'customers',
  auth: {
    cookies: { sameSite: 'Lax', secure: process.env.NODE_ENV === 'production' },
    // Keep legacy phone-only accounts readable; new registrations enforce email in the route.
    loginWithUsername: { allowEmailLogin: true, requireEmail: false, requireUsername: true },
    tokenExpiration: 60 * 60 * 24 * 7, // 7 days
    verify: {
      generateEmailHTML: async (args) => {
        const { token, user } = args || {}
        const { verificationEmail } = await import('@/lib/email-templates')
        const { absoluteURL } = await import('@/lib/email-html')
        return verificationEmail({ firstName: typeof user?.firstName === 'string' ? user.firstName : undefined, verificationURL: absoluteURL(`/verify-email#token=${encodeURIComponent(token || '')}`) }).html
      },
      generateEmailSubject: () => 'Verify your Pet Zone email',
    },
    forgotPassword: {
      // Payload 3.86 exposes only generateEmailHTML for native auth mail. The
      // template text output is retained for the shared email contract, but is
      // not consumed by this native auth callback.
      generateEmailHTML: async (args) => {
        const { token, user } = args || {}
        const { forgotPasswordEmail } = await import('@/lib/email-templates')
        const { absoluteURL } = await import('@/lib/email-html')
        return forgotPasswordEmail({ firstName: typeof user?.firstName === 'string' ? user.firstName : undefined, resetURL: absoluteURL(`/reset-password#token=${encodeURIComponent(token || '')}`) }).html
      },
      generateEmailSubject: () => 'Reset your Pet Zone password',
    },
  },
  admin: { hidden: true, useAsTitle: 'phone', defaultColumns: ['firstName', 'lastName', 'phone', 'email'] },
  access: {
    admin: () => false,
    create: () => false,
    read: ownCustomer,
    // Storefront account mutations must go through /api/store/account/* so
    // password checks, ownership, rate limits, and cleanup stay centralized.
    update: () => false,
    delete: () => false,
  },
  fields: [
    { name: 'firstName', type: 'text', required: true },
    { name: 'lastName', type: 'text', required: true },
    { name: 'phone', type: 'text', required: true, unique: true, index: true },
    { name: 'streetAddress', type: 'textarea', required: true },
    { name: 'city', type: 'text', required: true },
    { name: 'postalCode', type: 'text', required: true },
  ],
}
