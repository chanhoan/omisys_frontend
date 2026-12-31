import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
const server = vi.hoisted(() => ({ getCurrentUser: vi.fn(), getAddresses: vi.fn(), getPreorders: vi.fn() }))
vi.mock('../../lib/server-fetch', () => ({ ...server, admitted: (_path: string, work: Promise<unknown>) => work, unlessWaiting: (work: Promise<unknown>) => work }))

import PreorderPage from './page'

describe('PreorderPage', () => {
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  it('keeps the return address on the signup link for guests', async () => {
    server.getCurrentUser.mockResolvedValue(null)
    render(await PreorderPage({ searchParams: Promise.resolve({ gate: '1' }) }))
    expect(screen.getByRole('link', { name: '회원가입' })).toHaveAttribute('href', '/signup?next=/preorder')
  })
})

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('../../components/toast', () => ({ useToast: () => ({ show: vi.fn() }) }))

describe('PreorderPage list', () => {
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  async function show(page: unknown) {
    server.getPreorders.mockResolvedValue(page)
    server.getCurrentUser.mockResolvedValue({ username: 'kim' })
    server.getAddresses.mockResolvedValue([{ id: 1, isDefault: true }])
    render(await PreorderPage({ searchParams: Promise.resolve({}) }))
  }

  const past = '2000-01-01T10:00:00'
  const future = '2999-01-01T10:00:00'
  const preorder = (preOrderId: number, preOrderTitle: string, state: string, startDateTime: string, endDateTime: string) =>
    ({ preOrderId, productId: `p${preOrderId}`, preOrderTitle, state, startDateTime, endDateTime, releaseDateTime: future, availableQuantity: 4 })

  it('shows what can be done with open, scheduled and closed preorders', async () => {
    await show({ content: [
      preorder(1, '열린 드롭', 'OPEN_FOR_ORDER', past, future),
      preorder(2, '예정 드롭', 'INITIALIZED', future, future),
      preorder(3, '닫힌 드롭', 'OPEN_FOR_ORDER', past, past),
    ] })
    const [open, scheduled, closed] = screen.getAllByRole('listitem')
    expect(screen.getByText('진행 1건')).toBeVisible()
    expect(open).toHaveTextContent('잔여 4개')
    expect(within(open).getByRole('button', { name: '예약하기' })).toBeEnabled()
    expect(within(scheduled).getByRole('button', { name: '오픈 알림 신청' })).toBeVisible()
    expect(within(scheduled).getByLabelText('오픈까지 남은 시간')).toBeVisible()
    expect(within(closed).getByRole('button', { name: '마감됨' })).toBeDisabled()
    expect(within(closed).getByRole('link', { name: '일반 판매 보기 ›' })).toHaveAttribute('href', '/products/p3')
  })

  it('offers a retry when the list cannot be read', async () => {
    await show(null)
    expect(screen.getByText('사전예약을 불러오지 못했습니다')).toBeVisible()
    expect(screen.getByRole('link', { name: '다시 시도' })).toHaveAttribute('href', '/preorder')
  })

  it('says when nothing is scheduled', async () => {
    await show({ content: [] })
    expect(screen.getByText('예정된 사전예약이 없습니다')).toBeVisible()
  })
})
