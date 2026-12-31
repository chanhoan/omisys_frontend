import '@testing-library/jest-dom/vitest'

import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('./toast', () => ({ useToast: () => ({ show: vi.fn() }) }))

import { CheckoutResult } from './checkout-result'

const order = (orderState: string) => new Response(JSON.stringify({
  statusName: 'OK', message: null, data: { orderId: 12, orderNo: 'A-12', orderState, orderProducts: [], totalRealAmount: 5000 },
}), { status: 200 })
const flush = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('CheckoutResult', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

  it('confirms only after the server reports the order as paid', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(order('결제 대기중')).mockResolvedValueOnce(order('주문 완료')))
    render(<CheckoutResult orderId="12" status="success" />)

    expect(screen.getByText('결제 결과를 확인하고 있습니다')).toBeVisible()
    expect(screen.getByText('#12')).toBeVisible()
    await flush()
    expect(screen.queryByText('주문이 완료되었습니다')).not.toBeInTheDocument()
    await flush(2000)
    expect(screen.getByText('주문이 완료되었습니다')).toBeVisible()
    expect(screen.getByText('₩5,000')).toBeVisible()
  })

  it('stops checking and points to the order when confirmation is late', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 401 })))
    render(<CheckoutResult orderId="12" status="success" />)
    await flush(60_000)

    expect(screen.getByText('결제를 확인하고 있습니다')).toBeVisible()
    expect(screen.getByRole('link', { name: '주문 상세 보기' })).toHaveAttribute('href', '/account/orders/12')
    expect(fetch).toHaveBeenCalledTimes(6)
  })

  it('shows a failed payment with its reason and no retry loop', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => order('결제 대기중')))
    render(<CheckoutResult orderId="12" reason="사용자 취소" status="fail" />)
    await flush(60_000)

    expect(screen.getByText('결제가 완료되지 않았습니다')).toBeVisible()
    expect(screen.getByText('사용자 취소')).toBeVisible()
    expect(screen.getByRole('button', { name: '다시 결제하기' })).toBeEnabled()
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('guides to the order list when a failure comes back without an order', () => {
    vi.stubGlobal('fetch', vi.fn())
    render(<CheckoutResult status="fail" />)

    expect(screen.getByText('결제가 완료되지 않았습니다')).toBeVisible()
    expect(screen.getByRole('link', { name: '주문 내역 보기' })).toHaveAttribute('href', '/account/orders')
    expect(screen.queryByRole('button', { name: '다시 결제하기' })).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('does not report an unknown order state as paid', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => order('처음 보는 상태')))
    render(<CheckoutResult orderId="12" status="success" />)
    await flush(60_000)

    expect(screen.queryByText('주문이 완료되었습니다')).not.toBeInTheDocument()
    expect(screen.getByText('결제를 확인하고 있습니다')).toBeVisible()
  })

  it('does not trust a success status without an order', () => {
    vi.stubGlobal('fetch', vi.fn())
    render(<CheckoutResult status="success" />)

    expect(screen.getByText('결제가 완료되지 않았습니다')).toBeVisible()
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each(['success', 'fail'])('shows a cancelled order as cancelled after returning with status=%s', async (status) => {
    vi.stubGlobal('fetch', vi.fn(async () => order('CANCELED')))
    render(<CheckoutResult orderId="12" reason="사용자 취소" status={status} />)
    await flush(60_000)

    expect(screen.getByRole('heading', { name: '취소된 주문입니다' })).toBeVisible()
    expect(screen.getByText('이 주문은 결제할 수 없습니다.')).toBeVisible()
    expect(screen.getByText('사용한 쿠폰과 포인트는 돌려드립니다.')).toBeVisible()
    expect(screen.getByText('#A-12')).toBeVisible()
    expect(screen.getByText('주문 취소')).toHaveClass('status-cancelled')
    expect(screen.queryByText('결제 실패')).not.toBeInTheDocument()
    expect(screen.queryByText('사용자 취소')).not.toBeInTheDocument()
    expect(screen.queryByText(/30분/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]))
      .toEqual([['스토어 보기', '/shop'], ['주문 상세 보기', '/account/orders/12']])
    expect(fetch).toHaveBeenCalledOnce()
  })

  it.each([
    ['a pending order', () => order('PENDING_PAYMENT')],
    ['no order', () => new Response(null, { status: 401 })],
  ])('offers the retry window only after the lookup finds %s', async (_, reply) => {
    vi.stubGlobal('fetch', vi.fn(async () => reply()))
    render(<CheckoutResult orderId="12" reason="사용자 취소" status="fail" />)

    expect(screen.getByText('결제가 완료되지 않았습니다')).toBeVisible()
    expect(screen.getByText('사용자 취소')).toBeVisible()
    expect(screen.queryByText(/30분/)).not.toBeInTheDocument()
    await flush()
    expect(screen.getByText(/30분/)).toBeVisible()
  })
})
