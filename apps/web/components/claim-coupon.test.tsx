import '@testing-library/jest-dom/vitest'

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { eventCouponSchema } from '@omi/api'

import { couponBlockedReason } from '../lib/coupon'
import { clearSession, markSession } from '../lib/session'
import { ClaimCoupon } from './claim-coupon'

const push = vi.fn()
const refresh = vi.fn()
vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }))

const json = (status: number, data: unknown = null, message: string | null = null) => new Response(JSON.stringify({ statusName: 'X', message, data }), { status })
const box = (...ids: number[]) => json(200, {
  content: ids.map((couponId) => ({ couponId, name: '쿠폰', type: 'EVENT', discountType: 'PRICE', discountValue: 1000 })), totalElements: ids.length, totalPages: 1, number: 0,
})
const stock = (remainingQuantity: number) => json(200, [{ couponId: 7, name: '쿠폰', discountType: 'PRICE', discountValue: 1000, remainingQuantity }])

type Reply = () => Response | Promise<Response>
let post: Reply, mine: Reply, event: Reply
const calls = (part: string) => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes(part)).length
const show = (blocked: string | null = null) => render(<ClaimCoupon blocked={blocked} couponId={7} couponName="새해 쿠폰" eventId={3} remaining={5} />)
const claim = () => fireEvent.click(screen.getByRole('button', { name: '쿠폰 받기: 새해 쿠폰' }))
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('ClaimCoupon', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    push.mockClear(); refresh.mockClear()
    post = () => json(200, { message: '쿠폰 발급 중입니다.' }); mine = () => box(); event = () => stock(5)
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => (init?.method === 'POST' ? post() : url.includes('/api/coupons/me') ? mine() : event())))
  })
  afterEach(() => { cleanup(); clearSession(); vi.unstubAllGlobals(); vi.useRealTimers() })

  it('says received only after the coupon is in the account', async () => {
    show(); claim()
    await pass(0)
    expect(screen.getByRole('button')).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('발급 확인 중')
    await pass(2000)
    expect(screen.getByRole('status')).not.toHaveTextContent('받았습니다')
    mine = () => box(1, 7)
    await pass(2000)
    expect(screen.getByRole('status')).toHaveTextContent('쿠폰을 받았습니다.')
    expect(calls('/api/coupons/event/7')).toBe(1)
    expect(calls('/api/coupons/me')).toBe(2)
    expect(refresh).toHaveBeenCalled()
  })

  it('reports sold out when the coupon never arrives and none are left', async () => {
    event = () => stock(0)
    show(); claim()
    await pass(11_000)
    expect(screen.getByRole('status')).toHaveTextContent('모두 소진되었습니다.')
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('does not call the last coupon sold out for the member who got it', async () => {
    event = () => { mine = () => box(7); return stock(0) }
    show(); claim()
    await pass(11_000)
    expect(screen.getByRole('status')).toHaveTextContent('쿠폰을 받았습니다.')
  })

  it.each<[string, Reply, Reply]>([
    ['coupons are left', () => box(), () => stock(3)],
    ['the stock cannot be read', () => box(), () => json(500)],
    ['the account reads are queued', () => json(202), () => stock(3)],
  ])('stays undecided after ten seconds when %s', async (_name, nextMine, nextEvent) => {
    mine = nextMine; event = nextEvent
    show(); claim()
    await pass(11_000)
    expect(screen.getByRole('status')).toHaveTextContent('잠시 후 쿠폰함에서 확인해주세요.')
    expect(screen.getByRole('link', { name: '쿠폰함 보기' })).toHaveAttribute('href', '/account/benefits')
    const polls = calls('/api/coupons/me')
    await pass(30_000)
    expect(calls('/api/coupons/me')).toBe(polls)
  })

  it('sends a guest to login and back to the event', async () => {
    post = () => json(401)
    show(); claim()
    await pass(0)
    expect(push).toHaveBeenCalledWith('/login?next=%2Fevents%2F3')
    expect(calls('/api/coupons/me')).toBe(0)
  })

  it('leaves an expired session to the shared login redirect', async () => {
    markSession()
    vi.stubGlobal('fetch', vi.fn(async () => json(401)))
    const expired = vi.fn()
    window.addEventListener('omi:session-expired', expired)
    show(); claim()
    await pass(0)
    expect(expired).toHaveBeenCalledOnce()
    expect(push).not.toHaveBeenCalled()
  })

  it('waits in the queue and comes back when the request was not taken', async () => {
    post = () => json(202, { state: 'WAITING', rank: 2, retryAfterSeconds: 1 })
    show(); claim()
    await pass(0)
    expect(push).toHaveBeenCalledWith('/queue?next=%2Fevents%2F3')
    expect(calls('/api/coupons/me')).toBe(0)
  })

  it('explains a refused request and allows another try', async () => {
    post = () => json(404, null, '쿠폰을 찾을 수 없습니다.')
    show(); claim()
    await pass(0)
    expect(screen.getByRole('status')).toHaveTextContent('쿠폰을 찾을 수 없습니다.')
    expect(screen.getByRole('button')).toBeEnabled()
  })

  it('does not claim failure when the response is lost', async () => {
    post = () => Promise.reject(new TypeError('Failed to fetch'))
    show(); claim()
    await pass(0)
    expect(screen.getByRole('status')).toHaveTextContent('응답을 받지 못했습니다. 쿠폰함을 먼저 확인해주세요.')
  })

  it('stops checking after leaving the page', async () => {
    const view = show(); claim()
    await pass(2000)
    view.unmount()
    const polls = calls('/api/coupons/me')
    await pass(10_000)
    expect(calls('/api/coupons/me')).toBe(polls)
  })

  it('shows why a coupon cannot be claimed', () => {
    show('이미 받은 쿠폰입니다.')
    expect(screen.getByRole('button')).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('이미 받은 쿠폰입니다.')
  })
})

describe('couponBlockedReason', () => {
  const now = new Date('2026-12-30T12:00:00Z')
  const coupon = { couponId: 7, name: '쿠폰', discountType: 'PRICE', discountValue: 1000, remainingQuantity: 1, startDate: '2026-12-01T00:00:00Z', endDate: '2026-12-31T00:00:00Z' }
  it('reads the backend response as documented', () => {
    // SOURCE: omisys PR #53 의 응답 예시
    const parsed = eventCouponSchema.parse({
      couponId: 1, name: '신규 회원 쿠폰', discountType: 'PRICE', discountValue: 5000, minBuyPrice: 30000, maxDiscountPrice: null,
      remainingQuantity: 97, startDate: '2026-12-30T01:00:00Z', endDate: '2027-01-29T01:00:00Z',
    })
    expect(couponBlockedReason(parsed, false, new Date('2026-12-30T00:59:59Z'))).toContain('아직')
    expect(couponBlockedReason(parsed, false, new Date('2026-12-30T01:00:00Z'))).toBeNull()
    expect(couponBlockedReason(parsed, false, new Date('2027-01-29T01:00:00Z'))).toContain('끝난')
  })

  it.each([
    ['open', {}, false, null],
    ['owned', { remainingQuantity: 0 }, true, '이미 받은'],
    ['sold out', { remainingQuantity: 0 }, false, '모두 소진'],
    ['ended', { endDate: '2026-12-30T12:00:00Z' }, false, '기간이 끝난'],
    ['not started', { startDate: '2026-12-31T00:00:00Z' }, false, '아직 받을 수 있는 기간'],
  ])('%s', (_name, change, owned, expected) => {
    const reason = couponBlockedReason({ ...coupon, ...change }, owned, now)
    if (expected === null) expect(reason).toBeNull()
    else expect(reason).toContain(expected)
  })
})
