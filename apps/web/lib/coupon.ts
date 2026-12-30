import type { Coupon, EventCoupon } from '@omi/api'
import { formatWon } from '@omi/domain'

// shortcut: 최근 받은 100장까지만 본다. 한 회원이 그보다 많이 받으면 단건 확인 API 가 필요하다.
export const MY_COUPONS_PATH = '/api/coupons/me?page=0&size=100&sort=id,desc'

type Terms = Pick<Coupon, 'discountType' | 'discountValue' | 'minBuyPrice' | 'maxDiscountPrice'>

export function couponAmount(coupon: Terms): string {
  return coupon.discountType === 'PERCENTAGE' ? `${coupon.discountValue}%` : formatWon(coupon.discountValue)
}

export function couponConditions(coupon: Terms): string {
  const parts: string[] = []
  if (coupon.minBuyPrice) parts.push(`${formatWon(coupon.minBuyPrice)} 이상`)
  if (coupon.maxDiscountPrice) parts.push(`최대 ${formatWon(coupon.maxDiscountPrice)}`)
  return parts.length > 0 ? parts.join(' · ') : '금액 조건 없음'
}

/** 받을 수 없는 이유. 받을 수 있으면 null. */
export function couponBlockedReason(coupon: EventCoupon, owned: boolean, now = new Date()): string | null {
  if (owned) return '이미 받은 쿠폰입니다.'
  if (coupon.endDate != null && new Date(coupon.endDate) <= now) return '기간이 끝난 쿠폰입니다.'
  if (coupon.remainingQuantity <= 0) return '모두 소진되었습니다.'
  if (coupon.startDate != null && new Date(coupon.startDate) > now) return '아직 받을 수 있는 기간이 아닙니다.'
  return null
}
