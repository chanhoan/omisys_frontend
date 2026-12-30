import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }
let pathname = '/'
vi.mock('next/navigation', () => ({ usePathname: () => pathname, useRouter: () => router }))

import { markSession, SESSION_EXPIRED_EVENT } from '../lib/session'
import { SessionKeeper } from './session-keeper'

async function visit(path: string, signedOut: boolean) {
  pathname = path.split('?')[0]
  window.history.replaceState(null, '', path)
  await act(async () => { render(<SessionKeeper signedOut={signedOut} />) })
}

describe('SessionKeeper', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    window.localStorage.clear()
    Object.values(router).forEach((mock) => mock.mockClear())
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })))
  })
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

  it('leaves guests and fresh sessions alone', async () => {
    await visit('/', true)
    markSession()
    await visit('/shop', false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('renews before the token runs out and redraws the page', async () => {
    markSession()
    vi.setSystemTime(Date.now() + 56 * 60_000)
    await visit('/shop', false)
    expect(fetch).toHaveBeenCalledWith('/api/auth/refresh', expect.objectContaining({ method: 'POST' }))
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  // jsdom 은 문서 이동을 구현하지 않아 도착지는 브라우저 확인으로만 볼 수 있다. 여기서는 라우터를 쓰지 않는 것까지 본다.
  it('renews on the login page and leaves by a document navigation', async () => {
    markSession()
    await visit('/login?next=%2Faccount', true)
    expect(fetch).toHaveBeenCalledWith('/api/auth/refresh', expect.anything())
    expect(router.refresh).not.toHaveBeenCalled()
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('stays on login when the session cannot be renewed', async () => {
    markSession()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 401 })))
    await visit('/login', true)
    expect(window.location.pathname).toBe('/login')
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('sends an expired action to login with the way back', async () => {
    await visit('/cart?a=1', false)
    act(() => { window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT)) })
    expect(router.push).toHaveBeenCalledWith('/login?next=%2Fcart%3Fa%3D1')
  })
})
