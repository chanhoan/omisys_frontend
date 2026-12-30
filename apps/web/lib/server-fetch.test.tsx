import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const redirect = vi.fn((url: string) => { throw new Error(`redirect:${url}`) })
vi.mock('next/headers', () => ({ cookies: async () => ({ toString: () => 'accessToken=a' }) }))
vi.mock('next/navigation', () => ({ redirect: (url: string) => redirect(url) }))

import { admitted, getCurrentUser, getOrders, QueueWaitingError, unlessWaiting } from './server-fetch'

const respondWith = (status: number, data: unknown = null) => vi.stubGlobal('fetch', vi.fn(async () => (
  new Response(JSON.stringify({ statusName: 'X', message: null, data }), { status })
)))

describe('server fetch while queued', () => {
  beforeEach(() => vi.stubEnv('OMISYS_GATEWAY_URL', 'http://gateway'))
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

  it('separates waiting from signed-out and failed reads', async () => {
    respondWith(202, { state: 'WAITING', rank: 3, retryAfterSeconds: 30 })
    await expect(getCurrentUser()).rejects.toBeInstanceOf(QueueWaitingError)
    respondWith(401)
    await expect(getCurrentUser()).resolves.toBeNull()
    respondWith(500)
    await expect(getOrders()).resolves.toBeNull()
  })

  it('sends a page to the queue with the way back, and only blanks optional parts', async () => {
    respondWith(202)
    await expect(admitted('/account/orders', getOrders())).rejects.toThrow('redirect:/queue?next=%2Faccount%2Forders')
    await expect(unlessWaiting(getCurrentUser())).resolves.toBeNull()
  })

  it('passes other errors and results through', async () => {
    await expect(admitted('/x', Promise.resolve(1))).resolves.toBe(1)
    await expect(admitted('/x', Promise.reject(new Error('other')))).rejects.toThrow('other')
    await expect(unlessWaiting(Promise.reject(new Error('other')))).rejects.toThrow('other')
  })
})
