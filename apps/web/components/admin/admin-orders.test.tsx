import '@testing-library/jest-dom/vitest'

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

const refresh = vi.fn()
vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/orders', useRouter: () => ({ refresh, push: vi.fn() }), useSearchParams: () => new URLSearchParams() }))
vi.mock('../toast', () => ({ useToast: () => ({ show: vi.fn() }) }))
vi.mock('../../lib/server-fetch', () => ({ admitted: (_: string, work: Promise<unknown>) => work, serverGet: vi.fn() }))

import AdminOrdersPage from '../../app/admin/orders/page'
import { ORDER_STATE_NAMES } from '../../lib/order-state'
import { serverGet } from '../../lib/server-fetch'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('cancels an order only from the states the server accepts', async () => {
  const states = Object.keys(ORDER_STATE_NAMES)
  vi.mocked(serverGet).mockResolvedValue({
    content: states.map((orderState, index) => ({ orderId: index + 1, userId: 5, orderState, productIds: [], totalQuantity: 1, orderDate: '2026-12-30T10:00:00' })),
    number: 0, totalPages: 1, totalElements: states.length,
  })
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: 2 }), { status: 200 })))
  render(await AdminOrdersPage({ searchParams: Promise.resolve({}) }))

  const rows = screen.getAllByRole('row').slice(1)
  const cancellable = states.filter((_, index) => within(rows[index] as HTMLElement).queryByRole('button', { name: '주문 취소' }))
  expect(cancellable).toEqual(['PENDING_PAYMENT', 'COMPLETED'])

  fireEvent.click(within(rows[1] as HTMLElement).getByRole('button', { name: '주문 취소' }))
  expect(fetch).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog')).toHaveTextContent('주문한 회원에게 돌아가며')
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '주문 취소' }))
  await waitFor(() => expect(refresh).toHaveBeenCalled())
  expect(fetch).toHaveBeenCalledWith('/api/orders/2/cancel', { method: 'PATCH' })
})
