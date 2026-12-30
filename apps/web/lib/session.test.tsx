import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearSession, markSession, SESSION_EXPIRED_EVENT, SessionExpiredError, sessionFetch, sessionIssuedAt, sessionMutate } from './session'

const reply = (status: number) => new Response(null, { status: status === 200 ? 200 : status })
const calls = (path: string) => vi.mocked(fetch).mock.calls.filter(([url]) => url === path).length

/** refresh 성공 전에는 401, 뒤에는 200 을 주는 서버. */
function stubServer(refreshStatus: number) {
  let valid = false
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/auth/refresh') {
      valid = refreshStatus === 200
      return reply(refreshStatus)
    }
    return reply(valid ? 200 : 401)
  }))
}

describe('sessionFetch', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(() => vi.unstubAllGlobals())

  it('returns a guest 401 without trying to refresh', async () => {
    stubServer(200)
    expect((await sessionFetch('/api/carts')).status).toBe(401)
    expect(calls('/api/auth/refresh')).toBe(0)
  })

  it('refreshes once for concurrent expired requests and retries each', async () => {
    markSession()
    stubServer(200)
    const results = await Promise.all([sessionFetch('/api/a'), sessionFetch('/api/b'), sessionFetch('/api/c')])

    expect(results.map((result) => result.status)).toEqual([200, 200, 200])
    expect(calls('/api/auth/refresh')).toBe(1)
  })

  it('only retries when another request renewed the session meanwhile', async () => {
    markSession()
    let first = true
    vi.stubGlobal('fetch', vi.fn(async () => {
      if (!first) return reply(200)
      first = false
      markSession()
      return reply(401)
    }))

    expect((await sessionFetch('/api/a')).status).toBe(200)
    expect(calls('/api/auth/refresh')).toBe(0)
  })

  it('ends the session and announces it when a mutation cannot be renewed', async () => {
    markSession()
    stubServer(401)
    const expired = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, expired)

    await expect(sessionFetch('/api/carts')).rejects.toBeInstanceOf(SessionExpiredError)
    expect(expired).not.toHaveBeenCalled()
    expect(sessionIssuedAt()).toBeNull()

    markSession()
    await expect(sessionFetch('/api/orders', { method: 'POST' })).rejects.toBeInstanceOf(SessionExpiredError)
    expect(expired).toHaveBeenCalledOnce()
    window.removeEventListener(SESSION_EXPIRED_EVENT, expired)
    clearSession()
  })

  it('keeps the session when the refresh endpoint is down', async () => {
    markSession()
    stubServer(503)
    await expect(sessionFetch('/api/orders', { method: 'POST' })).rejects.toThrow('로그인 상태를 확인하지 못했습니다')
    expect(sessionIssuedAt()).not.toBeNull()
  })

  it('does not report a queued mutation as applied', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(202)))
    await expect(sessionMutate('/api/reviews', { method: 'POST' })).rejects.toThrow('접속자가 많아')
  })
})
