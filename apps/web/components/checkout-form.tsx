'use client'

import { apiResponseSchema, productDetailSchema, queueApiResponseSchema, type Address, type Coupon } from '@omi/api'
import { type CartItemView, formatDate, formatWon, getShippingFee } from '@omi/domain'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { resolveCheckoutUrl } from '../lib/checkout-url'
import { sessionFetch } from '../lib/session'
import { useCart } from './cart-provider'
import { FormErrorBox } from './form-error-box'
import { LockIcon, PinIcon } from './icons'
import { rememberQueueIntent } from './queue-intent-store'
import { StateBlock } from './state-block'
import { usePageRestore } from './use-page-restore'

interface CheckoutFormProps {
  addresses: Address[]
  availablePoints: number
  coupons: Coupon[]
}

const PAY_METHODS = ['토스'] as const
// 주문 서비스는 이 태그가 있는 상품에만 쿠폰을 받는다.
// SOURCE: ../omisys OrderCreateService.java validateUseCoupon
const COUPON_TAG = 'COUPON'

/** 장바구니 응답에는 태그가 없어 상품 상세에서 읽는다. */
async function acceptsCoupon(productId: string): Promise<boolean> {
  try {
    const response = await fetch(`/api/products/detail/${encodeURIComponent(productId)}`)
    if (!response.ok) return false
    const parsed = apiResponseSchema(productDetailSchema).safeParse(await response.json())
    return parsed.success && parsed.data.data.product.tags.includes(COUPON_TAG)
  } catch {
    return false
  }
}

const lineTotal = (item: CartItemView) => item.discountedPrice * item.quantity

/** 서버는 쿠폰을 상품 한 줄에 한 번만 받는다. 할인은 금액이 클수록 커지므로 가장 비싼 줄을 고른다. */
export function pickCouponLine(items: readonly CartItemView[], couponProductIds: ReadonlySet<string>): CartItemView | null {
  return items
    .filter((item) => couponProductIds.has(item.productId))
    .reduce<CartItemView | null>((best, item) => (best === null || lineTotal(item) > lineTotal(best) ? item : best), null)
}

export function getCouponDiscount(coupon: Coupon, subtotal: number): number {
  if (coupon.minBuyPrice != null && subtotal < coupon.minBuyPrice) return 0

  const rawDiscount = coupon.discountType === 'PERCENTAGE'
    ? Math.floor(subtotal * (coupon.discountValue / 100))
    : coupon.discountValue
  const cappedDiscount = coupon.maxDiscountPrice == null
    ? rawDiscount
    : Math.min(rawDiscount, coupon.maxDiscountPrice)

  return Math.min(Math.max(cappedDiscount, 0), subtotal)
}

function parseCouponEndDate(value: string | number): Date | null {
  const normalized = typeof value === 'number' && /^\d{8}$/.test(String(value))
    ? `${String(value).slice(0, 4)}-${String(value).slice(4, 6)}-${String(value).slice(6, 8)}`
    : value
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : date
}

export function getCouponIneligibility(coupon: Coupon, subtotal: number, now = new Date()): string | null {
  if (coupon.minBuyPrice != null && subtotal < coupon.minBuyPrice) {
    return `${formatWon(coupon.minBuyPrice)} 이상인 상품에 사용할 수 있습니다.`
  }

  if (coupon.endDate != null) {
    const endDate = parseCouponEndDate(coupon.endDate)
    if (endDate != null && endDate.getTime() < now.getTime()) {
      return '사용 기간이 만료되었습니다.'
    }
  }

  return null
}

export function getPointLimit(availablePoints: number, payableAfterCoupon: number): number {
  return Math.max(0, Math.min(availablePoints, payableAfterCoupon))
}

function couponConditions(coupon: Coupon): string {
  const parts: string[] = []
  if (coupon.minBuyPrice) parts.push(`${formatWon(coupon.minBuyPrice)} 이상`)
  if (coupon.maxDiscountPrice) parts.push(`최대 ${formatWon(coupon.maxDiscountPrice)}`)
  if (coupon.endDate != null) {
    const endDate = parseCouponEndDate(coupon.endDate)
    if (endDate) parts.push(`${formatDate(endDate.toISOString())} 만료`)
  }
  return parts.length > 0 ? parts.join(' · ') : '금액 조건 없음'
}

export function CheckoutForm({ addresses, availablePoints, coupons }: CheckoutFormProps) {
  const router = useRouter()
  const { state, clear, syncSession } = useCart()
  const [addressId, setAddressId] = useState<number | ''>(addresses.find((address) => address.isDefault)?.id ?? addresses[0]?.id ?? '')
  const [selectedCouponId, setSelectedCouponId] = useState<number | null>(null)
  const [pointInput, setPointInput] = useState('0')
  const [payMethod, setPayMethod] = useState<string>(PAY_METHODS[0])
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const idempotencyKey = useRef<string | null>(null)
  const [couponProductIds, setCouponProductIds] = useState<ReadonlySet<string> | null>(null)
  const hasCoupons = coupons.length > 0
  const productIdKey = state.items.map((item) => item.productId).join(',')

  useEffect(() => {
    if (!hasCoupons || !productIdKey) return
    let cancelled = false
    const ids = productIdKey.split(',')
    void Promise.all(ids.map(acceptsCoupon)).then((accepted) => {
      if (!cancelled) setCouponProductIds(new Set(ids.filter((_, index) => accepted[index])))
    })
    return () => { cancelled = true }
  }, [hasCoupons, productIdKey])

  usePageRestore(() => {
    // 결제 페이지로 갈 때 주문은 이미 만들어졌고 서버 장바구니도 비었다. 다시 제출하면 새 주문이다.
    idempotencyKey.current = null
    setPending(false)
    void syncSession()
  })

  const subtotal = state.items.reduce(
    (sum, item) => sum + item.discountedPrice * item.quantity,
    0,
  )
  const selectedCoupon = coupons.find((coupon) => coupon.couponId === selectedCouponId) ?? null
  const couponLine = couponProductIds ? pickCouponLine(state.items, couponProductIds) : null
  const couponBase = couponLine ? lineTotal(couponLine) : 0
  const couponBlock = (coupon: Coupon) => {
    if (couponProductIds === null) return '적용할 수 있는 상품을 확인하고 있습니다.'
    if (couponLine === null) return '쿠폰을 쓸 수 있는 상품이 없습니다.'
    return getCouponIneligibility(coupon, couponBase)
  }
  const selectedCouponIneligibility = selectedCoupon == null ? null : couponBlock(selectedCoupon)
  const couponDiscount = selectedCoupon != null && selectedCouponIneligibility == null
    ? getCouponDiscount(selectedCoupon, couponBase)
    : 0
  const shippingFee = getShippingFee(subtotal)
  const pointLimit = getPointLimit(availablePoints, subtotal + shippingFee - couponDiscount)
  const requestedPoints = Number.parseInt(pointInput.replaceAll(',', ''), 10)
  const pointPrice = Number.isFinite(requestedPoints) ? Math.min(Math.max(requestedPoints, 0), pointLimit) : 0
  const total = Math.max(0, subtotal + shippingFee - couponDiscount - pointPrice)
  const hasAddress = addresses.length > 0

  if (state.items.length === 0) {
    return (
      <div className="checkout-empty">
        <p>장바구니가 비어 있습니다.</p>
        <Link className="button dark" href="/shop">스토어 보기</Link>
      </div>
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!addressId) { setError('배송지를 선택해주세요.'); return }
    if (selectedCouponIneligibility) { setError(selectedCouponIneligibility); return }
    setError('')
    setPending(true)
    try {
      idempotencyKey.current ??= crypto.randomUUID()
      const order = {
        orderType: 'STANDARD' as const,
        orderProductInfos: state.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          userCouponId: item.productId === couponLine?.productId ? selectedCoupon?.couponId ?? null : null,
        })),
        pointPrice,
        addressId,
      }
      const body = JSON.stringify(order)
      const res = await sessionFetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey.current,
        },
        body,
      })
      const payload: unknown = await res.json().catch(() => null)
      if (res.status === 202) {
        const queued = queueApiResponseSchema.safeParse(payload)
        if (!queued.success || queued.data.data.state !== 'WAITING') {
          throw new Error('대기열 응답을 확인할 수 없습니다. 다시 시도해주세요.')
        }
        rememberQueueIntent({
          method: 'POST',
          url: '/api/orders',
          body,
          contentType: 'application/json',
          idempotencyKey: idempotencyKey.current,
        })
        router.push('/queue')
        return
      }
      const result = payload as { data?: { orderId?: number; checkoutUrl?: string }; message?: string } | null
      if (!res.ok) throw new Error(result?.message ?? '주문 오류가 발생했습니다.')
      const { orderId, checkoutUrl } = result?.data ?? {}
      if (checkoutUrl) {
        // The payment provider has not confirmed the charge yet. Keep the cart until a
        // terminal result is available so a failed or cancelled payment can be retried.
        window.location.assign(resolveCheckoutUrl(checkoutUrl, window.location.origin))
      } else {
        await clear()
        idempotencyKey.current = null
        router.push(`/checkout/result?status=success&orderId=${orderId ?? ''}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '주문 오류가 발생했습니다.')
      setPending(false)
    }
  }

  return (
    <form className="checkout-layout" onSubmit={handleSubmit}>
      <div className="checkout-main">
        <section className="checkout-section">
          <h2>배송지</h2>
          {hasAddress ? (
            <>
              <ul className="address-radio-list">
                {addresses.map((addr) => (
                  <li key={addr.id}>
                    <label className="address-radio">
                      <input
                        checked={addressId === addr.id}
                        name="addressId"
                        onChange={() => setAddressId(addr.id)}
                        type="radio"
                        value={addr.id}
                      />
                      <span>
                        <strong>{addr.recipient}</strong> {addr.phoneNumber} {addr.isDefault ? <span className="address-default-tag">기본</span> : null}<br />
                        ({addr.zipcode}) {addr.address}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="form-actions">
                <Link className="button ghost small" href="/account/addresses">배송지 추가</Link>
                <Link className="button ghost small" href="/account/addresses">배송지 관리</Link>
              </div>
            </>
          ) : (
            <StateBlock
              action={<Link className="button dark" href="/account/addresses">배송지 추가</Link>}
              description="주문을 진행하려면 배송지를 먼저 등록해주세요."
              icon={<PinIcon />}
              style={{ padding: '44px 24px' }}
              title="등록된 배송지가 없습니다"
            />
          )}
        </section>

        <section className="checkout-section">
          <h2>주문 상품</h2>
          <ul className="checkout-items">
            {state.items.map((item) => (
              <li key={item.productId}>
                <span>{[item.name, [item.mainColor, item.size].filter(Boolean).join(' / ')].filter(Boolean).join(' · ')}</span>
                <span>×{item.quantity}</span>
                <span>{formatWon(item.discountedPrice * item.quantity)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="checkout-section">
          <h2>쿠폰</h2>
          <div className="coupon-select">
            {coupons.map((coupon) => {
              const ineligibility = couponBlock(coupon)
              const discount = ineligibility == null ? getCouponDiscount(coupon, couponBase) : 0
              return (
                <label className={ineligibility ? 'coupon-option is-disabled' : 'coupon-option'} key={coupon.couponId}>
                  <input
                    checked={selectedCouponId === coupon.couponId}
                    disabled={ineligibility !== null}
                    name="coupon"
                    onChange={() => setSelectedCouponId(coupon.couponId)}
                    type="radio"
                  />
                  <span className="coupon-option-body">
                    <strong>{coupon.name}</strong>
                    <span>{ineligibility ?? couponConditions(coupon)}</span>
                  </span>
                  <span className="coupon-option-cut">−{formatWon(discount)}</span>
                </label>
              )
            })}
            <label className="coupon-option">
              <input
                checked={selectedCouponId === null}
                name="coupon"
                onChange={() => setSelectedCouponId(null)}
                type="radio"
              />
              <span className="coupon-option-body"><strong>사용하지 않음</strong><span>쿠폰을 다음 주문에 사용합니다</span></span>
            </label>
          </div>
          {hasCoupons && couponLine ? <p className="app-note" style={{ marginTop: 12 }}>쿠폰은 한 상품에만 적용됩니다. 적용 상품: {couponLine.name}</p> : null}
        </section>

        <section className="checkout-section">
          <h2>포인트</h2>
          <div className="point-field">
            <div className="point-input">
              <input
                aria-label="사용할 포인트"
                inputMode="numeric"
                onChange={(event) => setPointInput(event.target.value.replace(/[^0-9]/g, ''))}
                type="text"
                value={pointInput}
              />
              <button className="button ghost" onClick={() => setPointInput(String(pointLimit))} type="button">전액 사용</button>
            </div>
            <p className="point-avail">보유 <b>{availablePoints.toLocaleString('ko-KR')} P</b> · 이 주문에 최대 <b>{pointLimit.toLocaleString('ko-KR')} P</b> 사용 가능</p>
          </div>
        </section>

        <section className="checkout-section">
          <h2>결제 수단</h2>
          <div className="pay-methods">
            {PAY_METHODS.map((method) => (
              <label className="pay-method" key={method}>
                <input checked={payMethod === method} name="pay" onChange={() => setPayMethod(method)} type="radio" />{method}
              </label>
            ))}
          </div>
          <p className="app-note" style={{ marginTop: 12 }}>결제처 화면으로 이동한 뒤 자동으로 돌아옵니다.</p>
        </section>
      </div>

      <aside className="checkout-summary">
        <p className="eyebrow">ORDER TOTAL</p>
        <div className="summary-row"><span>상품 금액</span><strong>{formatWon(subtotal)}</strong></div>
        <div className="summary-row"><span>배송비</span><span>{shippingFee === 0 ? '무료' : formatWon(shippingFee)}</span></div>
        {couponDiscount > 0 ? <div className="summary-row discount-row"><span>쿠폰 할인</span><span>−{formatWon(couponDiscount)}</span></div> : null}
        {pointPrice > 0 ? <div className="summary-row discount-row"><span>포인트 사용</span><span>−{formatWon(pointPrice)}</span></div> : null}
        <div className="summary-row summary-total"><span>결제 금액</span><strong>{formatWon(total)}</strong></div>
        {error ? <FormErrorBox style={{ marginTop: 14 }}>{error}</FormErrorBox> : null}
        <button className="button dark full" disabled={pending || !hasAddress} style={{ marginTop: 16 }} type="submit">
          {pending ? '주문 처리 중…' : !hasAddress ? '배송지를 선택해주세요' : `${formatWon(total)} 결제하기`}
        </button>
        <p className="idem-note"><LockIcon /><span>암호화된 경로로 진행됩니다.</span></p>
      </aside>
    </form>
  )
}
