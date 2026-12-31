import '@testing-library/jest-dom/vitest'

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { catalogProducts } from '@omi/domain'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resolveCheckoutUrl } from '../lib/checkout-url'
import { CheckoutForm, getCouponDiscount, getCouponIneligibility, getPointLimit, pickCouponLine } from './checkout-form'
import { clearQueuedIntent, getQueuedIntent } from './queue-intent-store'

const clear = vi.fn(async () => {})
const push = vi.fn()
const syncSession = vi.fn(async () => true)
const cartState = {
  items: [{ productId: '4c3b9b32-6a4a-4b61-a7a0-83f4c62b1e2a', name: 'Shirt', discountedPrice: 100_000, quantity: 1 }],
}

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
vi.mock('./cart-provider', () => ({ useCart: () => ({ state: cartState, clear, syncSession }) }))

const ADDRESS = { id: 1, recipient: 'Kim', phoneNumber: '010-0000-0000', zipcode: '12345', address: 'Seoul' }
const PERCENT_COUPON = {
  couponId: 5,
  name: '10% coupon',
  type: 'DISCOUNT',
  discountType: 'PERCENTAGE',
  discountValue: 10,
  minBuyPrice: 80_000,
  maxDiscountPrice: 7_000,
}

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

const detail = (productId: string, tags: string[]) => response({
  statusName: 'OK', message: null, data: { product: { ...catalogProducts[0], productId, tags }, reviews: null },
})

/** 상품 상세는 쿠폰 태그를 붙여 답하고, 주문은 `order` 로 답한다. */
function stubFetch(order: () => Response, tagsOf: (productId: string) => string[] = () => ['COUPON']) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const productId = url.split('/api/products/detail/')[1]
    return productId ? detail(productId, tagsOf(productId)) : order()
  }))
}

const orderCalls = () => vi.mocked(fetch).mock.calls.filter(([url]) => url === '/api/orders') as [string, RequestInit][]

const restore = (persisted: boolean) => fireEvent(window, Object.assign(new Event('pageshow'), { persisted }))

describe('CheckoutForm', () => {
  beforeEach(() => {
    clear.mockClear()
    push.mockClear()
    syncSession.mockClear()
    clearQueuedIntent()
    vi.stubGlobal('fetch', vi.fn(async () => response({ statusName: 'OK', message: null, data: { orderId: 9 } })))
    vi.stubGlobal('crypto', { randomUUID: vi.fn(() => 'request-key') })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('caps percentage coupons and bounds point use to the discounted order price', () => {
    expect(getCouponDiscount(PERCENT_COUPON, 100_000)).toBe(7_000)
    expect(getCouponDiscount(PERCENT_COUPON, 79_999)).toBe(0)
    expect(getPointLimit(200_000, 93_000)).toBe(93_000)
    expect(getPointLimit(-1, 93_000)).toBe(0)
  })

  it('marks coupons below their threshold or past their end date ineligible', () => {
    expect(getCouponIneligibility(PERCENT_COUPON, 10_000)).toContain('80,000')
    expect(getCouponIneligibility({ ...PERCENT_COUPON, endDate: '2020-01-01' }, 100_000, new Date('2021-01-01'))).toContain('만료')
    expect(getCouponIneligibility({ ...PERCENT_COUPON, minBuyPrice: null, endDate: 'not-a-date' }, 1)).toBeNull()
    expect(getCouponIneligibility({ ...PERCENT_COUPON, minBuyPrice: null, endDate: 20200101 }, 1, new Date('2021-01-01'))).toContain('만료')
  })

  it('calculates uncapped fixed discounts and never discounts more than the order total', () => {
    const fixedCoupon = { ...PERCENT_COUPON, discountType: 'FIXED', discountValue: 20_000, minBuyPrice: null, maxDiscountPrice: null }

    expect(getCouponDiscount(fixedCoupon, 30_000)).toBe(20_000)
    expect(getCouponDiscount({ ...fixedCoupon, discountValue: 40_000 }, 30_000)).toBe(30_000)
    expect(getPointLimit(20_000, 93_000)).toBe(20_000)
  })

  it('sends only eligible selected coupon and bounded points in the order payload', async () => {
    stubFetch(() => response({ statusName: 'OK', message: null, data: { orderId: 9 } }))
    render(<CheckoutForm addresses={[ADDRESS]} availablePoints={4_000} coupons={[PERCENT_COUPON]} />)

    await waitFor(() => expect(screen.getByRole('radio', { name: /10% coupon/i })).toBeEnabled())
    fireEvent.click(screen.getByRole('radio', { name: /10% coupon/i }))
    fireEvent.change(screen.getByRole('textbox', { name: '사용할 포인트' }), { target: { value: '9000' } })
    fireEvent.click(screen.getByRole('button', { name: /결제하기/ }))

    await waitFor(() => expect(orderCalls()).toHaveLength(1))
    const [, init] = orderCalls()[0]
    expect(JSON.parse(String(init.body))).toMatchObject({
      pointPrice: 4_000,
      addressId: 1,
      orderProductInfos: [{ productId: cartState.items[0].productId, quantity: 1, userCouponId: 5 }],
    })
    expect(init.headers).toMatchObject({ 'Idempotency-Key': 'request-key' })
    await waitFor(() => expect(clear).toHaveBeenCalledOnce())
  })

  it('applies one coupon to the most expensive product that accepts coupons, priced on that line', async () => {
    const items = cartState.items
    const line = (productId: string, discountedPrice: number, quantity: number) => ({ productId, name: productId, discountedPrice, quantity })
    const plain = '11111111-1111-4111-8111-111111111111'
    const cheap = '22222222-2222-4222-8222-222222222222'
    const best = '33333333-3333-4333-8333-333333333333'
    cartState.items = [line(plain, 500_000, 1), line(cheap, 50_000, 1), line(best, 30_000, 2)]
    stubFetch(() => response({ statusName: 'OK', message: null, data: { orderId: 9 } }), (id) => (id === plain ? [] : ['COUPON']))
    render(<CheckoutForm addresses={[ADDRESS]} availablePoints={0} coupons={[{ ...PERCENT_COUPON, minBuyPrice: 60_000 }]} />)

    await waitFor(() => expect(screen.getByRole('radio', { name: /10% coupon/i })).toBeEnabled())
    fireEvent.click(screen.getByRole('radio', { name: /10% coupon/i }))
    fireEvent.click(screen.getByRole('button', { name: '₩604,000 결제하기' }))

    await waitFor(() => expect(orderCalls()).toHaveLength(1))
    const body = JSON.parse(String(orderCalls()[0][1].body)) as { orderProductInfos: { userCouponId: number | null }[] }
    expect(body.orderProductInfos.map((info) => info.userCouponId)).toEqual([null, null, 5])
    cartState.items = items
  })

  it('disables coupons when no product accepts them', async () => {
    stubFetch(() => response({}), () => [])
    render(<CheckoutForm addresses={[ADDRESS]} availablePoints={0} coupons={[PERCENT_COUPON]} />)

    expect(await screen.findByText('쿠폰을 쓸 수 있는 상품이 없습니다.')).toBeVisible()
    expect(screen.getByRole('radio', { name: /10% coupon/i })).toBeDisabled()
    expect(pickCouponLine([], new Set())).toBeNull()
  })

  it('keeps the cart and idempotency key when an order request fails, so the shopper can retry', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(response({ statusName: 'BAD_REQUEST', message: 'Try again', data: null }, 400))
      .mockResolvedValueOnce(response({ statusName: 'OK', message: null, data: { orderId: 9 } })))
    render(<CheckoutForm addresses={[ADDRESS]} availablePoints={0} coupons={[]} />)

    fireEvent.click(screen.getByRole('button', { name: /결제하기/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again')
    expect(clear).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /결제하기/ }))
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    const [, firstInit] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    const [, secondInit] = vi.mocked(fetch).mock.calls[1] as [string, RequestInit]
    expect(firstInit.headers).toMatchObject({ 'Idempotency-Key': 'request-key' })
    expect(secondInit.headers).toMatchObject({ 'Idempotency-Key': 'request-key' })
  })

  it('rejects checkout redirects that are not same-origin or https', () => {
    const origin = 'https://shop.example.com'

    expect(resolveCheckoutUrl('#payment-provider', origin)).toBe(`${origin}/#payment-provider`)
    expect(resolveCheckoutUrl('https://pg.example.com/pay', origin)).toBe('https://pg.example.com/pay')
    expect(() => resolveCheckoutUrl('javascript:alert(1)', origin)).toThrow('결제 페이지 주소가 올바르지 않습니다.')
    expect(() => resolveCheckoutUrl('http://pg.example.com/pay', origin)).toThrow('결제 페이지 주소가 올바르지 않습니다.')
    expect(() => resolveCheckoutUrl('data:text/html,<script>', origin)).toThrow('결제 페이지 주소가 올바르지 않습니다.')
  })

  it('keeps the cart when the order response sends the shopper to an external payment step', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response({
      statusName: 'OK',
      message: null,
      data: { orderId: 9, checkoutUrl: '#payment-provider' },
    })))
    render(<CheckoutForm addresses={[ADDRESS]} availablePoints={0} coupons={[]} />)

    fireEvent.click(screen.getByRole('button', { name: /결제하기/ }))

    await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
    expect(clear).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('preserves a queued order for replay instead of treating admission as success', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response({
      statusName: 'ACCEPTED',
      message: null,
      data: { state: 'WAITING', rank: 5, retryAfterSeconds: 30 },
    }, 202)))
    render(<CheckoutForm addresses={[ADDRESS]} availablePoints={0} coupons={[]} />)

    fireEvent.click(screen.getByRole('button', { name: /결제하기/ }))

    await waitFor(() => expect(push).toHaveBeenCalledWith('/queue'))
    expect(clear).not.toHaveBeenCalled()
    expect(getQueuedIntent()).toMatchObject({
      method: 'POST',
      url: '/api/orders',
      idempotencyKey: 'request-key',
    })
  })

  it('disables checkout without a delivery address', () => {
    render(<CheckoutForm addresses={[]} availablePoints={0} coupons={[]} />)

    expect(screen.getByRole('button', { name: '배송지를 선택해주세요' })).toBeDisabled()
  })

  it('renders an empty-cart recovery action without attempting an order', () => {
    const items = cartState.items
    cartState.items = []
    render(<CheckoutForm addresses={[ADDRESS]} availablePoints={0} coupons={[]} />)

    expect(screen.getByRole('link', { name: '스토어 보기' })).toHaveAttribute('href', '/shop')
    expect(fetch).not.toHaveBeenCalled()
    cartState.items = items
  })

  describe('shipping fee', () => {
    const items = cartState.items
    const priced = (discountedPrice: number) => { cartState.items = [{ ...items[0], discountedPrice }] }
    const shippingRow = () => screen.getByText('배송비').parentElement
    const fixedCoupon = { ...PERCENT_COUPON, discountType: 'FIXED', discountValue: 5_000, minBuyPrice: null, maxDiscountPrice: null }

    afterEach(() => { cartState.items = items })

    it.each([
      [19_999, '₩3,000', '₩22,999'],
      [20_000, '무료', '₩20,000'],
    ])('adds it to the total of a %i won order', (price, fee, total) => {
      priced(price)
      render(<CheckoutForm addresses={[ADDRESS]} availablePoints={0} coupons={[]} />)

      expect(shippingRow()).toHaveTextContent(`배송비${fee}`)
      expect(screen.getByRole('button', { name: `${total} 결제하기` })).toBeEnabled()
    })

    it('judges free shipping on the product amount before the coupon', async () => {
      priced(22_000)
      stubFetch(() => response({}))
      render(<CheckoutForm addresses={[ADDRESS]} availablePoints={0} coupons={[fixedCoupon]} />)

      await waitFor(() => expect(screen.getByRole('radio', { name: /10% coupon/i })).toBeEnabled())
      fireEvent.click(screen.getByRole('radio', { name: /10% coupon/i }))

      expect(shippingRow()).toHaveTextContent('배송비무료')
      expect(screen.getByRole('button', { name: '₩17,000 결제하기' })).toBeEnabled()
    })

    it('lets points cover the fee while the coupon stays on the product amount', async () => {
      priced(10_000)
      stubFetch(() => response({}))
      render(<CheckoutForm addresses={[ADDRESS]} availablePoints={50_000} coupons={[{ ...PERCENT_COUPON, minBuyPrice: null }]} />)

      await waitFor(() => expect(screen.getByRole('radio', { name: /10% coupon/i })).toBeEnabled())
      fireEvent.click(screen.getByRole('radio', { name: /10% coupon/i }))
      fireEvent.click(screen.getByRole('button', { name: '전액 사용' }))

      expect(screen.getByRole('textbox', { name: '사용할 포인트' })).toHaveValue('12000')
      expect(screen.getByRole('button', { name: '₩0 결제하기' })).toBeEnabled()
    })
  })

  it('lets a shopper return to no coupon and apply all usable points', async () => {
    stubFetch(() => response({}))
    render(<CheckoutForm addresses={[ADDRESS]} availablePoints={2_000} coupons={[PERCENT_COUPON]} />)

    await waitFor(() => expect(screen.getByRole('radio', { name: /10% coupon/i })).toBeEnabled())
    fireEvent.click(screen.getByRole('radio', { name: /10% coupon/i }))
    fireEvent.click(screen.getByRole('radio', { name: /사용하지 않음/ }))
    fireEvent.click(screen.getByRole('button', { name: '전액 사용' }))

    expect(screen.getByRole('textbox', { name: '사용할 포인트' })).toHaveValue('2000')
    expect(screen.getByText(/이 주문에 최대/)).toHaveTextContent('2,000 P')
  })

  it('unlocks the form as a new order when Back restores the page from the payment step', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { origin: 'https://omi.test', assign })
    vi.stubGlobal('crypto', { randomUUID: vi.fn().mockReturnValueOnce('first-key').mockReturnValueOnce('second-key') })
    vi.stubGlobal('fetch', vi.fn(async () => response({
      statusName: 'OK', message: null, data: { orderId: 9, checkoutUrl: 'https://pay.toss.im/x' },
    })))
    render(<CheckoutForm addresses={[ADDRESS]} availablePoints={0} coupons={[]} />)

    fireEvent.click(screen.getByRole('button', { name: /결제하기/ }))
    await waitFor(() => expect(assign).toHaveBeenCalledOnce())

    restore(false)
    expect(screen.getByRole('button', { name: '주문 처리 중…' })).toBeDisabled()
    expect(syncSession).not.toHaveBeenCalled()

    restore(true)
    expect(syncSession).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: /결제하기/ }))
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2))
    expect(orderCalls()[1][1].headers).toMatchObject({ 'Idempotency-Key': 'second-key' })
  })

  it('stops listening for page restores once unmounted', () => {
    render(<CheckoutForm addresses={[ADDRESS]} availablePoints={0} coupons={[]} />).unmount()
    restore(true)

    expect(syncSession).not.toHaveBeenCalled()
  })
})
