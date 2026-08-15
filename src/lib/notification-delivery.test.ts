// @vitest-environment node

import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const lockTails = new Map<string, Promise<void>>()
  const releases = new WeakMap<object, () => void>()
  return {
    getEmailConfig: vi.fn(() => ({ host: 'smtp.titan.email', port: 465, secure: true, user: 'order@petzone.com.bd', pass: 'test-only', fromAddress: 'order@petzone.com.bd', fromName: 'PetZone', adminOrderEmail: 'order@petzone.com.bd' })),
    createLocalReq: vi.fn(async ({}, payload) => ({ payload })),
    initTransaction: vi.fn(async () => true),
    commitTransaction: vi.fn(async (req: object) => { releases.get(req)?.() }),
    killTransaction: vi.fn(async () => undefined),
    acquireAdvisoryLocks: vi.fn(async (_payload: unknown, req: object, keys: string[]) => {
      const key = keys[0]
      const previous = lockTails.get(key) ?? Promise.resolve()
      let release!: () => void
      const current = new Promise<void>((resolve) => { release = resolve })
      lockTails.set(key, current)
      await previous
      releases.set(req, release)
    }),
  }
})

vi.mock('payload', () => ({
  createLocalReq: mocks.createLocalReq,
  initTransaction: mocks.initTransaction,
  commitTransaction: mocks.commitTransaction,
  killTransaction: mocks.killTransaction,
}))
vi.mock('./advisory-locks', () => ({ acquireAdvisoryLocks: mocks.acquireAdvisoryLocks }))
vi.mock('./email-config', () => ({ getEmailConfig: mocks.getEmailConfig }))

import { deliverNotification, MAX_NOTIFICATION_ATTEMPTS, NOTIFICATION_RETRY_DELAYS_MS } from './notification-delivery'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

type NotificationFixture = {
  id: number
  eventKey: string
  kind: string
  recipient: string
  subject: string
  status: string
  attempts: number
  errorCode?: string
  payload: Record<string, unknown>
  lastAttemptAt?: string
  nextAttemptAt?: string
}

function notification(): NotificationFixture {
  return {
    id: 11,
    eventKey: 'appointment:11:requested',
    kind: 'appointment_request',
    recipient: 'order@petzone.com.bd',
    subject: 'New appointment',
    status: 'pending',
    attempts: 0,
    payload: { ownerName: 'Test Owner', contact: '01712345678', petName: 'Milo', petType: 'Cat', reason: 'Checkup' },
  }
}

function payloadMock(doc = notification()) {
  const state = { doc }
  const sendEmail = vi.fn(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10))
    return { messageId: 'message-1' }
  })
  const payload = {
    findByID: vi.fn(async () => ({ ...state.doc })),
    update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      state.doc = { ...state.doc, ...data }
      return state.doc
    }),
    sendEmail,
  }
  return { payload, state, sendEmail }
}

function failingPayloadMock(doc = notification(), error = Object.assign(new Error('AUTH password=secret recipient=customer@example.com'), { code: 'EAUTH', responseCode: 535 })) {
  const state = { doc }
  const sendEmail = vi.fn(async () => { throw error })
  const payload = {
    findByID: vi.fn(async () => ({ ...state.doc })),
    update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => { state.doc = { ...state.doc, ...data }; return state.doc }),
    sendEmail,
  }
  return { payload, state, sendEmail }
}

describe('notification delivery claiming', () => {
  it('allows only one concurrent worker to claim a notification', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://petzone.com.bd')
    const { payload, state, sendEmail } = payloadMock()

    await Promise.all([
      deliverNotification(payload as never, 11),
      deliverNotification(payload as never, 11),
    ])

    expect(sendEmail).toHaveBeenCalledOnce()
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ messageId: expect.stringMatching(/^<petzone-[a-f0-9]{64}@petzone\.com\.bd>$/) }))
    expect(state.doc.status).toBe('sent')
    expect(mocks.acquireAdvisoryLocks).toHaveBeenCalledTimes(2)
  })

  it('reclaims stale processing notifications but skips active processing', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://petzone.com.bd')
    const stale = payloadMock({ ...notification(), status: 'processing', lastAttemptAt: new Date(Date.now() - 10 * 60_000).toISOString(), attempts: 1 })
    await deliverNotification(stale.payload as never, 11)
    expect(stale.sendEmail).toHaveBeenCalledOnce()

    const active = payloadMock({ ...notification(), status: 'processing', lastAttemptAt: new Date().toISOString(), attempts: 1 })
    await deliverNotification(active.payload as never, 11)
    expect(active.sendEmail).not.toHaveBeenCalled()
  })

  it('stops delivery after a terminal failure state', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://petzone.com.bd')
    const terminal = payloadMock({ ...notification(), status: 'failed', attempts: 4 })
    await deliverNotification(terminal.payload as never, 11)
    expect(terminal.sendEmail).not.toHaveBeenCalled()
  })

  it('uses exactly four SMTP attempts including the initial delivery', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://petzone.com.bd')
    const fixture = failingPayloadMock()
    const attempts: number[] = []
    for (let attempt = 1; attempt <= MAX_NOTIFICATION_ATTEMPTS + 1; attempt += 1) {
      try { await deliverNotification(fixture.payload as never, 11) } catch { /* expected */ }
      attempts.push(fixture.sendEmail.mock.calls.length)
      if (fixture.state.doc.status === 'failed') break
      fixture.state.doc.nextAttemptAt = undefined
    }
    expect(attempts).toEqual([1, 2, 3, 4])
    expect(fixture.state.doc.status).toBe('failed')
    expect(fixture.state.doc.errorCode).toBe('SMTP_AUTH_FAILED')
    expect(fixture.payload.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'failed', errorCode: 'SMTP_AUTH_FAILED' }) }))
    expect(NOTIFICATION_RETRY_DELAYS_MS).toEqual([120_000, 240_000, 480_000])
  })

  it('does not claim a notification before nextAttemptAt', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://petzone.com.bd')
    const fixture = failingPayloadMock({ ...notification(), attempts: 1, nextAttemptAt: new Date(Date.now() + 60_000).toISOString() })
    await deliverNotification(fixture.payload as never, 11)
    expect(fixture.sendEmail).not.toHaveBeenCalled()
    expect(fixture.state.doc.status).toBe('pending')
  })
})
