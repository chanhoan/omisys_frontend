import { formatDateTime } from '@omi/domain'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { Sentences, splitSentences } from '../../../components/sentences'
import { ClaimCoupon } from '../../../components/claim-coupon'
import { couponAmount, couponBlockedReason, couponConditions } from '../../../lib/coupon'
import { formatStamp } from '../../../lib/format'
import { getEvent, getEventCoupons, getOwnedCouponIds, unlessWaiting } from '../../../lib/server-fetch'

interface EventDetailPageProps { params: Promise<{ eventId: string }> }

export async function generateMetadata({ params }: EventDetailPageProps): Promise<Metadata> {
  const { eventId } = await params
  const event = await getEvent(Number(eventId))
  return { title: event?.title ?? 'Event' }
}

function isLive(startAt: string | null | undefined, endAt: string | null | undefined, now = new Date()): boolean {
  const start = startAt ? new Date(startAt) : null
  const end = endAt ? new Date(endAt) : null
  if (start && !Number.isNaN(start.getTime()) && start.getTime() > now.getTime()) return false
  if (end && !Number.isNaN(end.getTime()) && end.getTime() < now.getTime()) return false
  return true
}

export default async function EventDetailPage({ params }: EventDetailPageProps) {
  const { eventId } = await params
  const [event, coupons, ownedIds] = await Promise.all([
    getEvent(Number(eventId)), unlessWaiting(getEventCoupons(Number(eventId))), unlessWaiting(getOwnedCouponIds()),
  ])
  if (!event) notFound()
  const live = isLive(event.startAt, event.endAt)

  return (
    <section className="feature-page section">
      <div className="feature-image">
        {event.imgUrl ? <Image alt={event.title} fill sizes="(max-width: 900px) 100vw, 55vw" src={event.imgUrl} /> : null}
      </div>
      <div className="feature-copy">
        <p className="eyebrow">EVENT · {live ? '진행 중' : '종료'}</p>
        <h1>{event.title}</h1>
        <p><Sentences sentences={splitSentences(event.content)} /></p>
        {event.startAt || event.endAt ? (
          <p className="event-period" style={{ marginBottom: 24 }}>
            {event.startAt ? formatDateTime(event.startAt) : ''}{event.startAt && event.endAt ? ' – ' : ''}{event.endAt ? formatDateTime(event.endAt) : ''}
          </p>
        ) : null}
        {coupons === null ? <p className="app-note" style={{ marginBottom: 24 }}>쿠폰 정보를 불러오지 못했습니다. 잠시 후 새로고침해주세요.</p> : null}
        {coupons?.length ? (
          <ul aria-label="이벤트 쿠폰" className="coupon-list event-coupons">
            {coupons.map((coupon) => (
              <li className="coupon-card" key={coupon.couponId}>
                <strong>{coupon.name}</strong>
                <span>{couponAmount(coupon)}</span>
                <span className="coupon-min">{couponConditions(coupon)}</span>
                <span className="coupon-min">{formatStamp(coupon.startDate)} – {formatStamp(coupon.endDate)}</span>
                <ClaimCoupon
                  blocked={couponBlockedReason(coupon, ownedIds?.includes(coupon.couponId) ?? false)}
                  couponId={coupon.couponId}
                  couponName={coupon.name}
                  eventId={event.id}
                  remaining={coupon.remainingQuantity}
                />
              </li>
            ))}
          </ul>
        ) : null}
        <div className="form-actions" style={{ marginTop: 0 }}>
          <Link className="button dark" href="/shop">스토어 보기</Link>
          <Link className="button ghost" href="/account/benefits">쿠폰 확인</Link>
        </div>
      </div>
    </section>
  )
}
