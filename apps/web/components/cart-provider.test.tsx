import '@testing-library/jest-dom/vitest'

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { catalogProducts } from '@omi/domain'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { clearSession, markSession } from '../lib/session'
import { CartProvider, useCart } from './cart-provider'

const first = catalogProducts[0]
const second = catalogProducts[1]
const reply = (status: number) => new Response(JSON.stringify({ data: null }), { status })

// GET /api/carts 는 비워두고, 변경 요청만 각 테스트가 정한다.
function setup(mutate: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => (init ? mutate() : Promise.resolve(reply(401)))))
  return renderHook(() => useCart(), { wrapper: CartProvider })
}

const row = (productId: string, quantity: number) => ({
  productId, quantity, name: 'Server item', originalPrice: 1000, discountedPrice: 1000, discountPercent: 0, thumbnailImgUrl: null,
})
const cartReply = (rows: object[]) => new Response(JSON.stringify({ statusName: 'OK', message: null, data: rows }), { status: 200 })

async function seeded() {
  let next = () => Promise.resolve(reply(201))
  const view = setup(() => next())
  await act(async () => { await view.result.current.add(first) })
  await act(async () => { await view.result.current.add(second) })
  return { ...view, respond: (fn: () => Promise<Response>) => { next = fn } }
}

const lines = (items: readonly { productId: string; quantity: number }[]) => items.map((item) => [item.productId, item.quantity])

const failures: [string, () => Promise<Response>][] = [
  ['202 waiting', () => Promise.resolve(reply(202))],
  ['500', () => Promise.resolve(reply(500))],
  ['thrown fetch', () => Promise.reject(new Error('offline'))],
]

describe('CartProvider', () => {
  afterEach(() => { cleanup(); clearSession(); vi.unstubAllGlobals() })

  it('moves guest items to the account after login and empties the view after logout', async () => {
    let signedIn = false
    const server = new Map<string, number>()
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      if (!signedIn) return reply(401)
      if (!init) return cartReply([...server].map(([id, quantity]) => row(id, quantity)))
      const item = JSON.parse(String(init.body)) as { productId: string; quantity: number }
      server.set(item.productId, (server.get(item.productId) ?? 0) + item.quantity)
      return reply(201)
    }))
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider })
    await act(async () => { await result.current.add(first) })

    expect(vi.mocked(fetch).mock.calls.filter(([, init]) => !init)).toHaveLength(0)

    signedIn = true
    markSession()
    let moved: boolean | undefined
    await act(async () => { moved = await result.current.syncSession() })
    expect(moved).toBe(true)
    expect(lines(result.current.state.items)).toEqual([[first.productId, 1]])
    expect(result.current.state.items[0].name).toBe('Server item')

    signedIn = false
    clearSession()
    await act(async () => { await result.current.syncSession() })
    expect(result.current.state.items).toHaveLength(0)
  })

  it('reads the server cart only when someone may be signed in', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => cartReply([row(first.productId, 2)])))
    renderHook(() => useCart(), { wrapper: CartProvider })
    await act(async () => {})
    expect(fetch).not.toHaveBeenCalled()

    // 저장소가 막혀 로그인 표시가 없어도 인증 쿠키가 있으면 읽는다.
    const { result } = renderHook(() => useCart(), { wrapper: ({ children }) => <CartProvider hasToken>{children}</CartProvider> })
    await waitFor(() => expect(lines(result.current.state.items)).toEqual([[first.productId, 2]]))
  })

  it.each([
    ['200 with no rows', () => cartReply([])],
    ['400 for a missing cart', () => reply(400)],
  ])('treats %s as an empty cart', async (_name, answer) => {
    markSession()
    let cart: () => Response = () => cartReply([row(first.productId, 1)])
    vi.stubGlobal('fetch', vi.fn(async () => cart()))
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider })
    await waitFor(() => expect(result.current.state.items).toHaveLength(1))

    cart = answer
    await act(async () => { await result.current.syncSession() })
    expect(result.current.state.items).toHaveLength(0)
  })

  it('does not report success when a signed-in session has expired', async () => {
    markSession()
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => (init ? reply(401) : cartReply([row(second.productId, 1)]))))
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider })
    await waitFor(() => expect(result.current.state.items).toHaveLength(1))

    let applied: boolean | undefined
    await act(async () => { applied = await result.current.add(first) })
    expect(applied).toBe(false)
  })

  it.each([201, 401])('adds the item on %i', async (status) => {
    const { result } = setup(() => Promise.resolve(reply(status)))
    let applied: boolean | undefined
    await act(async () => { applied = await result.current.add(first) })

    expect(applied).toBe(true)
    expect(lines(result.current.state.items)).toEqual([[first.productId, 1]])
  })

  it.each(failures)('does not add the item on %s', async (_name, mutate) => {
    const { result } = setup(mutate)
    let applied: boolean | undefined
    await act(async () => { applied = await result.current.add(first) })

    expect(applied).toBe(false)
    expect(result.current.state.items).toHaveLength(0)
  })

  it.each(failures)('restores the quantity on %s', async (_name, mutate) => {
    const { result, respond } = await seeded()
    respond(mutate)
    let applied: boolean | undefined
    await act(async () => { applied = await result.current.setQuantity(first.productId, 2) })

    expect(applied).toBe(false)
    expect(lines(result.current.state.items)).toEqual([[first.productId, 1], [second.productId, 1]])
  })

  it.each(failures)('restores a removed item in place on %s', async (_name, mutate) => {
    const { result, respond } = await seeded()
    respond(mutate)
    let applied: boolean | undefined
    await act(async () => { applied = await result.current.remove(first.productId) })

    expect(applied).toBe(false)
    expect(lines(result.current.state.items)).toEqual([[first.productId, 1], [second.productId, 1]])
  })

  it('keeps a concurrent change to another item when rolling back', async () => {
    const { result, respond } = await seeded()
    let fail: (response: Response) => void = () => {}
    respond(() => new Promise((resolve) => { fail = resolve }))
    let removal: Promise<boolean> | undefined
    act(() => { removal = result.current.remove(second.productId) })
    await waitFor(() => expect(result.current.state.items).toHaveLength(1))

    respond(() => Promise.resolve(reply(200)))
    await act(async () => { await result.current.setQuantity(first.productId, 2) })
    await act(async () => { fail(reply(500)); await removal })

    expect(lines(result.current.state.items)).toEqual([[first.productId, 2], [second.productId, 1]])
  })

  it('restores a deleted item by posting its full quantity', async () => {
    const { result } = await seeded()
    await act(async () => { await result.current.setQuantity(first.productId, 2) })
    const item = result.current.state.items[0]
    await act(async () => { await result.current.remove(first.productId) })
    let applied: boolean | undefined
    await act(async () => { applied = await result.current.restore(item, 0) })

    expect(applied).toBe(true)
    expect(lines(result.current.state.items)).toEqual([[first.productId, 2], [second.productId, 1]])
    expect(fetch).toHaveBeenLastCalledWith('/api/carts/products', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ productId: first.productId, quantity: 2 }),
    }))
  })

  it.each(failures)('does not restore a deleted item on %s', async (_name, mutate) => {
    const { result, respond } = await seeded()
    const item = result.current.state.items[0]
    await act(async () => { await result.current.remove(first.productId) })
    respond(mutate)
    let applied: boolean | undefined
    await act(async () => { applied = await result.current.restore(item, 0) })

    expect(applied).toBe(false)
    expect(lines(result.current.state.items)).toEqual([[second.productId, 1]])
  })

  it('keeps optimistic changes for a guest', async () => {
    const { result, respond } = await seeded()
    respond(() => Promise.resolve(reply(401)))
    await act(async () => { await result.current.remove(first.productId) })

    expect(lines(result.current.state.items)).toEqual([[second.productId, 1]])
  })
})
