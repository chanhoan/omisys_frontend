import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const redirect = vi.fn((url: string) => { throw new Error(`redirect:${url}`) })
vi.mock('next/headers', () => ({ cookies: async () => ({ toString: () => 'accessToken=a' }) }))
vi.mock('next/navigation', () => ({ redirect: (url: string) => redirect(url) }))

import { admitted, getCurrentUser, getOrders, getProducts, QueueWaitingError, unlessWaiting } from './server-fetch'
import { PRODUCT_SORTS } from './product-sort'

const respondWith = (status: number, data: unknown = null) => vi.stubGlobal('fetch', vi.fn(async () => (
  new Response(JSON.stringify({ statusName: 'X', message: null, data }), { status })
)))

// SOURCE: ../omisys product-service SortOption.java. 서버는 대문자로 바꿔 이 이름만 받고, 다른 값이면 목록 전체가 실패한다.
const BACKEND_SORTS = ['MAX_PRICE', 'MIN_PRICE', 'SALES', 'NEWEST', 'REVIEW']

describe('product list sorting', () => {
  beforeEach(() => vi.stubEnv('OMISYS_GATEWAY_URL', 'http://gateway'))
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

  const sentSort = async (sort?: string) => {
    respondWith(200)
    await getProducts({ sort })
    return new URL(String(vi.mocked(fetch).mock.calls[0]?.[0])).searchParams.get('sort')
  }

  it('sends a name the backend accepts for every choice in the sort sheet', async () => {
    for (const { key } of PRODUCT_SORTS) expect(BACKEND_SORTS, key).toContain(await sentSort(key))
  })

  it('maps each choice, the default and an unknown address value', async () => {
    expect(await sentSort('popular')).toBe('SALES')
    expect(await sentSort('newest')).toBe('NEWEST')
    expect(await sentSort('price-low')).toBe('MIN_PRICE')
    expect(await sentSort()).toBe('SALES')
    expect(await sentSort('POPULAR')).toBe('SALES')
  })
})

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
