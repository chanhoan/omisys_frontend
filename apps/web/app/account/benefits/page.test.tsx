import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
const server = vi.hoisted(() => ({ getCurrentUser: vi.fn(), getMyTier: vi.fn(), getMyCoupons: vi.fn(), getMyPoints: vi.fn() }))
vi.mock('../../../lib/server-fetch', () => ({ ...server, admitted: (_path: string, work: Promise<unknown>) => work, unlessWaiting: (work: Promise<unknown>) => work }))

import BenefitsPage from './page'

describe('BenefitsPage', () => {
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  it('keeps the return address on the signup link for guests', async () => {
    render(await BenefitsPage({ searchParams: Promise.resolve({}) }))
    expect(screen.getByRole('link', { name: '회원가입' })).toHaveAttribute('href', '/signup?next=/account/benefits')
  })

  it('shows a dash for an unknown tier and no accrual promise', async () => {
    server.getCurrentUser.mockResolvedValue({ username: 'kim', point: 0 })
    render(await BenefitsPage({ searchParams: Promise.resolve({}) }))
    expect(screen.getByText('-')).toBeVisible()
    expect(screen.getByText('포인트를 쓰거나 돌려받으면 이곳에 표시됩니다.')).toBeVisible()
    expect(screen.queryByText(/SILVER|적립/)).toBeNull()
  })
})

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => '/account/benefits', useSearchParams: () => new URLSearchParams() }))
const push = vi.hoisted(() => vi.fn())

describe('BenefitsPage coupons and points', () => {
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  const day = 86_400_000
  const coupon = (couponId: number, name: string, days: number, terms = {}) =>
    ({ couponId, name, discountType: 'PRICE', discountValue: 1000, endDate: new Date(Date.now() + days * day - 1000).toISOString(), ...terms })

  async function show(coupons: unknown[], points: unknown[] = [], tab?: string) {
    server.getCurrentUser.mockResolvedValue({ username: 'kim', point: 1500 })
    server.getMyCoupons.mockResolvedValue({ content: coupons })
    server.getMyPoints.mockResolvedValue({ content: points })
    render(await BenefitsPage({ searchParams: Promise.resolve({ coupon: tab }) }))
  }

  const coupons = [
    coupon(1, '곧 끝남', 3, { minBuyPrice: 30000, maxDiscountPrice: 5000, discountType: 'PERCENTAGE', discountValue: 10 }),
    coupon(2, '넉넉함', 30),
    coupon(3, '지남', -3),
  ]

  it('lists usable coupons with their conditions and warns about the one expiring soon', async () => {
    await show(coupons)
    const [soon, later] = screen.getAllByRole('listitem')
    expect(soon).toHaveTextContent('곧 끝남10%₩30,000 이상 · 최대 ₩5,000')
    expect(soon).toHaveTextContent('3일 남음')
    expect(later).toHaveTextContent('금액 조건 없음')
    expect(later).not.toHaveTextContent('남음')
    expect(screen.queryByText('지남')).toBeNull()
    expect(screen.getByRole('button', { name: '기간 만료 1' })).toBeVisible()
  })

  it('shows only expired coupons on the expired tab', async () => {
    await show(coupons, [], 'expired')
    expect(screen.getByRole('listitem')).toHaveTextContent('지남')
    expect(screen.queryByText('곧 끝남')).toBeNull()
  })

  it.each([[undefined, '사용할 수 있는 쿠폰이 없습니다'], ['expired', '만료된 쿠폰이 없습니다']])('explains an empty %s tab', async (tab, message) => {
    await show([], [], tab)
    expect(screen.getByText(message)).toBeVisible()
  })

  it('shows earned and spent points with their sign', async () => {
    await show([], [{ pointHistoryId: 1, type: '환불', orderId: 7, point: 2000 }, { pointHistoryId: 2, type: '사용', point: -500 }])
    const [refund, spent] = screen.getAllByRole('listitem')
    expect(refund).toHaveTextContent('환불 · #7+2,000 P')
    expect(spent).toHaveTextContent('사용−500 P')
  })
})
