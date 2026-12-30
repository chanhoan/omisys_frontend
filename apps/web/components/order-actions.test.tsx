import '@testing-library/jest-dom/vitest'

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { OrderActions } from './order-actions'

const refresh = vi.fn()
const show = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
vi.mock('./toast', () => ({ useToast: () => ({ show }) }))

describe('OrderActions', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); refresh.mockClear(); show.mockClear() })

  it.each(['PENDING_PAYMENT', 'COMPLETED'])('offers cancelling while the server still accepts it: %s', (state) => {
    render(<OrderActions orderId={3} orderState={state} />)
    expect(screen.getByRole('button', { name: '주문 취소' })).toBeVisible()
  })

  it.each(['READY_FOR_SHIPMENT', 'SHIPPING', 'DELIVERED', 'PURCHASE_CONFIRMED', 'CANCELED'])('hides cancelling when the server refuses it: %s', (state) => {
    render(<OrderActions orderId={3} orderState={state} />)
    expect(screen.queryByRole('button', { name: '주문 취소' })).not.toBeInTheDocument()
  })

  it('cancels only after confirming', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ data: 3 }), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    render(<OrderActions orderId={3} orderState="COMPLETED" />)

    fireEvent.click(screen.getByRole('button', { name: '주문 취소' }))
    expect(fetch).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('button', { name: '주문 취소' }).at(-1) as HTMLElement)

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(fetch).toHaveBeenCalledWith('/api/orders/3/cancel', { method: 'PATCH' })
  })
})
