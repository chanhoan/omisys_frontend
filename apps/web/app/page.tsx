import type { Coupon } from '@omi/api'
import Image from 'next/image'
import Link from 'next/link'
import { Suspense } from 'react'

import { Banner } from '../components/banner'
import { ContinueRail } from '../components/continue-rail'
import { ProductGrid } from '../components/product-grid'
import { ProductGridSkeleton } from '../components/product-skeleton'
import { ProductShowcase } from '../components/product-showcase'
import { Sentences } from '../components/sentences'
import { StateBlock } from '../components/state-block'
import { getCategories, getCurrentUser, getEvents, getMyCoupons, getMyTier, getProducts, unlessWaiting } from '../lib/server-fetch'

// 카테고리 응답에는 사진이 없다. 사진을 준비한 카테고리만, 서버에 실제로 있을 때 보여준다.
const CATEGORY_PHOTOS = [
  { name: '아우터', src: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=85' },
  { name: '티셔츠', src: 'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=900&q=85' },
  { name: '가방', src: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=85' },
] as const

const campaignSentences = ['형태를 지키는 소재.', '이번 에디트에서 만나보세요.'] as const

function parseCouponDate(value: string | number | null | undefined): Date | null {
  if (value == null) return null
  const raw = String(value)
  const normalized = /^\d{8}$/.test(raw) ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}` : raw
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : date
}

/** 시안의 개인화 배너는 "가장 먼저 만료되는 쿠폰"을 알린다. 만료 예정 쿠폰이 없으면 배너를 걸지 않는다. */
export function findExpiringCoupon(coupons: readonly Coupon[], now = new Date()): { coupon: Coupon; daysLeft: number } | null {
  let soonest: { coupon: Coupon; daysLeft: number } | null = null
  for (const coupon of coupons) {
    const endDate = parseCouponDate(coupon.endDate)
    if (endDate === null) continue
    const daysLeft = Math.ceil((endDate.getTime() - now.getTime()) / 86_400_000)
    if (daysLeft < 0 || daysLeft > 30) continue
    if (soonest === null || daysLeft < soonest.daysLeft) soonest = { coupon, daysLeft }
  }
  return soonest
}

function couponAmountLabel(coupon: Coupon): string {
  return coupon.discountType === 'PERCENTAGE'
    ? `${coupon.discountValue}% 쿠폰`
    : `${coupon.discountValue.toLocaleString('ko-KR')}원 쿠폰`
}

export default async function HomePage() {
  const [productPage, user, tier, coupons, eventPage, categories] = await Promise.all([
    getProducts({ sort: 'newest', size: 4 }), unlessWaiting(getCurrentUser()), unlessWaiting(getMyTier()), unlessWaiting(getMyCoupons()), getEvents(0), getCategories(),
  ])
  const events = (eventPage?.content ?? []).filter((event) => !event.endAt || new Date(event.endAt) >= new Date()).slice(0, 2)
  const membershipTier = tier?.tier ?? user?.tier
  const categoryTiles = CATEGORY_PHOTOS.flatMap(({ name, src }) => {
    const match = (categories ?? []).flatMap((category) => [category, ...(category.subCategories ?? [])]).find((category) => category.name === name)
    return match ? [{ categoryId: match.categoryId, name, src }] : []
  })
  const expiring = user ? findExpiringCoupon(coupons?.content ?? []) : null
  const listedProducts = productPage?.content ?? []

  return <>
    {user ? <section className="section home-benefits" style={{ paddingBottom: 0 }}>
      <div className="benefits-summary" style={{ margin: 0 }}>
        <div className="benefit-stat"><span>등급</span><strong>{membershipTier ?? 'MEMBER'}</strong></div>
        <div className="benefit-stat"><span>포인트</span><strong>{(user.point ?? 0).toLocaleString('ko-KR')} P</strong></div>
        <div className="benefit-stat"><span>사용 가능 쿠폰</span><strong>{coupons?.totalElements ?? 0}</strong></div>
      </div>
      {expiring ? <Banner style={{ marginTop: 16 }} tone="info">
        {membershipTier ?? 'MEMBER'} 등급 전용 <b>{couponAmountLabel(expiring.coupon)}</b>이 {expiring.daysLeft}일 후 만료됩니다.
      </Banner> : null}
    </section> : null}

    <ProductShowcase membershipTier={user ? membershipTier : undefined} products={listedProducts} />

    <section className="section band-surface">
      <div className="section-heading"><div><h2>{user ? '이어서 보기.' : '새로 나온 제품.'}</h2></div><Link className="more-link" href="/shop">모두 보기 ›</Link></div>
      <Suspense fallback={<ProductGridSkeleton count={4} />}>
        {listedProducts.length === 0 ? <StateBlock
          action={<Link className="button dark" href={productPage ? '/shop' : '/'}>{productPage ? '스토어 보기' : '다시 시도'}</Link>}
          description={productPage ? '새 제품이 공개되면 이곳에 표시됩니다.' : '일시적인 오류입니다. 잠시 후 다시 시도해주세요.'}
          title={productPage ? '아직 공개된 제품이 없습니다' : '제품을 불러오지 못했습니다'}
        />
          : user ? <ContinueRail products={listedProducts} />
            : <ProductGrid products={listedProducts} />}
      </Suspense>
    </section>

    {categoryTiles.length > 0 ? <section className="section">
      <div className="section-heading"><div><h2>카테고리</h2></div><Link className="more-link" href="/shop">전체 보기 ›</Link></div>
      <div className="category-tiles">{categoryTiles.map(({ categoryId, name, src }) => <Link className="category-tile" href={`/shop?categoryId=${categoryId}`} key={categoryId}><Image alt="" fill sizes="(max-width: 900px) 100vw, 33vw" src={src} /><span className="category-tile-label"><h2>{name}</h2></span></Link>)}</div>
    </section> : null}

    {events.length > 0 ? <section className="section home-events">
      <div className="section-heading"><h2>이벤트</h2><Link className="more-link" href="/events">모두 보기 ›</Link></div>
      <ul className="event-list">{events.map((event) => <li className="event-card" key={event.id}><Link href={`/events/${event.id}`}><span className="event-image">{event.imgUrl ? <Image alt={event.title} fill sizes="100vw" src={event.imgUrl} /> : null}</span><span className="event-copy"><h2>{event.title}</h2></span></Link></li>)}</ul>
    </section> : null}

    <section className="campaign-split section home-card">
      <div className="campaign-image"><Image alt="소재 에디토리얼" fill sizes="(max-width: 720px) 100vw, 50vw" src="https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1200&q=85" /></div>
      <div className="campaign-copy">
        <h2>부드러운 구조.</h2>
        <p><Sentences sentences={campaignSentences} /></p>
        <Link className="text-link light-link" href="/shop">에디트 살펴보기 ›</Link>
      </div>
    </section>
  </>
}
