import '@testing-library/jest-dom/vitest'

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { OrderActions } from './order-actions'

const refresh = vi.fn()
const show = vi.fn()
const assign = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
vi.mock('./toast', () => ({ useToast: () => ({ show }) }))

const reply = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))
const buttons = () => screen.queryAllByRole('button').map((button) => button.textContent)
const confirm = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }))
  expect(fetch).not.toHaveBeenCalled()
  fireEvent.click(screen.getAllByRole('button', { name }).at(-1) as HTMLElement)
}

describe('OrderActions', () => {
  beforeEach(() => { vi.stubGlobal('location', { origin: 'https://omi.test', assign }) })
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); refresh.mockClear(); show.mockClear(); assign.mockClear() })

  it.each([
    ['PENDING_PAYMENT', ['결제하기', '주문 취소']],
    ['COMPLETED', ['주문 취소']],
    ['READY_FOR_SHIPMENT', []],
    ['SHIPPING', []],
    ['DELIVERED', ['구매 확정']],
    ['PURCHASE_CONFIRMED', []],
    ['CANCELED', []],
  ])('offers only what the server accepts for %s', (state, expected) => {
    render(<OrderActions orderId={3} orderState={state} />)
    expect(buttons()).toEqual(expected)
  })

  it('cancels only after confirming', async () => {
    reply(200, { data: 3 })
    render(<OrderActions orderId={3} orderState="COMPLETED" />)
    confirm('주문 취소')
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetch).toHaveBeenCalledWith('/api/orders/3/cancel', { method: 'PATCH' })
  })

  it('confirms a purchase only after confirming', async () => {
    reply(200, { data: 3 })
    render(<OrderActions orderId={3} orderState="DELIVERED" />)
    confirm('구매 확정')
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetch).toHaveBeenCalledWith('/api/orders/3/purchase-confirm', { method: 'PATCH' })
  })

  it('asks for a new payment page every time', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { orderId: 3, checkoutUrl: 'https://pay.toss.im/x' } }))))
    render(<OrderActions orderId={3} orderState="PENDING_PAYMENT" />)
    fireEvent.click(screen.getByRole('button', { name: '결제하기' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://pay.toss.im/x'))
    expect(fetch).toHaveBeenCalledWith('/api/orders/3/checkout', { method: 'POST' })
  })

  it('re-enables payment and reloads the order when Back restores the page', async () => {
    reply(200, { data: { orderId: 3, checkoutUrl: 'https://pay.toss.im/x' } })
    render(<OrderActions orderId={3} orderState="PENDING_PAYMENT" />)
    fireEvent.click(screen.getByRole('button', { name: '결제하기' }))
    await waitFor(() => expect(assign).toHaveBeenCalled())

    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: false }))
    expect(screen.getByRole('button', { name: '결제 페이지 여는 중…' })).toBeDisabled()
    expect(refresh).not.toHaveBeenCalled()

    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))
    expect(screen.getByRole('button', { name: '결제하기' })).toBeEnabled()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it.each([
    [409, { message: '결제를 기다리는 주문이 아닙니다.' }, '결제를 기다리는 주문이 아닙니다.'],
    [503, {}, '결제 페이지를 열지 못했습니다. 잠시 후 다시 시도해주세요.'],
    [200, { data: { orderId: 3, checkoutUrl: 'javascript:alert(1)' } }, '결제 페이지 주소가 올바르지 않습니다.'],
    [200, { data: { orderId: 3 } }, '결제 페이지를 열지 못했습니다. 잠시 후 다시 시도해주세요.'],
  ])('explains a failed payment start (%s) and shows the current state again', async (status, body, message) => {
    reply(status, body)
    render(<OrderActions orderId={3} orderState="PENDING_PAYMENT" />)
    fireEvent.click(screen.getByRole('button', { name: '결제하기' }))
    await waitFor(() => expect(show).toHaveBeenCalledWith(message))
    expect(assign).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '결제하기' })).toBeEnabled()
  })
})
