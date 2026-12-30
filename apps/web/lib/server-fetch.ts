import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'

import {
  addressSchema,
  apiResponseSchema,
  categorySchema,
  couponPageSchema,
  deliveryDetailSchema,
  deliveryPageSchema,
  eventCouponSchema,
  eventPageSchema,
  eventSchema,
  orderDetailSchema,
  orderPageSchema,
  pointPageSchema,
  preorderPageSchema,
  preorderSchema,
  productDetailSchema,
  productPageSchema,
  reviewPageSchema,
  searchResultPageSchema,
  trackingHistorySchema,
  userSchema,
  userTierSchema,
  type Address,
  type Category,
  type CouponPage,
  type DeliveryDetail,
  type DeliveryPage,
  type EventCoupon,
  type EventItem,
  type EventPage,
  type OrderDetail,
  type OrderPage,
  type PointPage,
  type Preorder,
  type PreorderPage,
  type Product,
  type ProductPage,
  type ReviewPage,
  type SearchResultPage,
  type TrackingHistory,
  type User,
  type UserTier,
} from '@omi/api'

import { MY_COUPONS_PATH } from './coupon'
import { backendSort } from './product-sort'

function gateway(): string {
  const url = process.env.OMISYS_GATEWAY_URL
  if (!url) throw new Error('OMISYS_GATEWAY_URL is not configured')
  return url.replace(/\/$/, '')
}

/** 게이트웨이가 조회를 처리하지 않고 대기열에 세웠다. 데이터 없음이나 비로그인과 다르다. */
export class QueueWaitingError extends Error {
  constructor() {
    super('접속 대기 중입니다.')
    this.name = 'QueueWaitingError'
  }
}

/** 대기열에 섰으면 대기 화면으로 보내고, 차례가 되면 `path` 로 돌아온다. */
export async function admitted<T>(path: string, work: Promise<T>): Promise<T> {
  try {
    return await work
  } catch (error) {
    if (error instanceof QueueWaitingError) redirect(`/queue?${new URLSearchParams({ next: path }).toString()}`)
    throw error
  }
}

/** 공개 화면에 덧붙이는 개인 정보용. 대기 중이면 그 부분만 비우고 화면은 그대로 보여준다. */
export async function unlessWaiting<T>(work: Promise<T | null>): Promise<T | null> {
  try {
    return await work
  } catch (error) {
    if (error instanceof QueueWaitingError) return null
    throw error
  }
}

export async function serverGet<T>(
  path: string,
  schema: z.ZodType<T>,
  options: { auth?: boolean; revalidate?: number } = {},
): Promise<T | null> {
  try {
    const hdrs: Record<string, string> = {}
    if (options.auth) {
      const cookieStore = await cookies()
      const cookieHeader = cookieStore.toString()
      if (cookieHeader) hdrs.cookie = cookieHeader
    }

    const fetchOptions: RequestInit = { headers: hdrs }
    if (options.revalidate !== undefined) {
      fetchOptions.next = { revalidate: options.revalidate }
    } else {
      fetchOptions.cache = 'no-store'
    }

    const res = await fetch(`${gateway()}${path}`, fetchOptions)
    if (res.status === 202) throw new QueueWaitingError()
    if (!res.ok) return null

    const json: unknown = await res.json()
    const parsed = apiResponseSchema(schema).safeParse(json)
    if (!parsed.success) return null
    return parsed.data.data
  } catch (error) {
    if (error instanceof QueueWaitingError) throw error
    return null
  }
}

export interface ProductQuery {
  categoryId?: number
  sort?: string
  page?: number
  size?: number
  brandName?: string
  minPrice?: number
  maxPrice?: number
}

export async function getProducts(query: ProductQuery = {}): Promise<ProductPage | null> {
  const params = new URLSearchParams()
  if (query.categoryId !== undefined) params.set('categoryId', String(query.categoryId))
  params.set('sort', backendSort(query.sort))
  if (query.page !== undefined) params.set('page', String(query.page))
  params.set('size', String(query.size ?? 30))
  if (query.brandName) params.set('brandName', query.brandName)
  if (query.minPrice !== undefined) params.set('minPrice', String(query.minPrice))
  if (query.maxPrice !== undefined) params.set('maxPrice', String(query.maxPrice))

  const qs = params.toString()
  return serverGet(`/api/products/search${qs ? `?${qs}` : ''}`, productPageSchema, { revalidate: 60 })
}

// `GET /api/products/search/{productId}`(검색 인덱스 단건 조회)는 쓰지 않는다. detail 응답이
// 재고·상세 이미지·리뷰까지 담은 상위집합이라 같은 목적의 경로를 둘로 늘릴 이유가 없다.
export async function getProduct(productId: string): Promise<Product | null> {
  const detail = await serverGet(
    `/api/products/detail/${encodeURIComponent(productId)}`,
    productDetailSchema,
    { revalidate: 60 },
  )
  return detail?.product ?? null
}

export async function getCategories(): Promise<Category[] | null> {
  return serverGet('/api/categories/search', z.array(categorySchema), { revalidate: 300 })
}

export async function getCurrentUser(): Promise<User | null> {
  return serverGet('/api/users/me', userSchema, { auth: true })
}

export async function getAddresses(): Promise<Address[] | null> {
  return serverGet('/api/address/me', z.array(addressSchema), { auth: true })
}

export async function getOrders(page = 0): Promise<OrderPage | null> {
  return serverGet(
    `/api/orders/me?page=${page}&size=10`,
    orderPageSchema,
    { auth: true },
  )
}

export async function getOrderDetail(orderId: number): Promise<OrderDetail | null> {
  return serverGet(`/api/orders/${orderId}`, orderDetailSchema, { auth: true })
}

export async function getSearch(keyword: string, page = 0): Promise<SearchResultPage | null> {
  const params = new URLSearchParams({ keyword, page: String(page), pageSize: '20' })
  return serverGet(`/api/search?${params.toString()}`, searchResultPageSchema)
}

export async function getEvents(page = 0): Promise<EventPage | null> {
  return serverGet(`/api/events?page=${page}&size=12`, eventPageSchema, { revalidate: 60 })
}

export async function getEvent(eventId: number): Promise<EventItem | null> {
  return serverGet(`/api/events/${eventId}`, eventSchema, { revalidate: 60 })
}

export async function getPreorders(page = 0): Promise<PreorderPage | null> {
  return serverGet(`/api/preorders/search?page=${page}&size=12`, preorderPageSchema, { revalidate: 60 })
}

export async function getPreorder(preOrderId: number): Promise<Preorder | null> {
  return serverGet(`/api/preorders/search/${preOrderId}`, preorderSchema, { revalidate: 60 })
}

export async function getMyCoupons(page = 0): Promise<CouponPage | null> {
  // 정렬하지 않으면 오래된 순이라 방금 받은 쿠폰이 첫 화면에 없을 수 있다.
  return serverGet(`/api/coupons/me?page=${page}&size=20&sort=id,desc`, couponPageSchema, { auth: true })
}

export async function getOwnedCouponIds(): Promise<number[] | null> {
  const page = await serverGet(MY_COUPONS_PATH, couponPageSchema, { auth: true })
  return page?.content.map((coupon) => coupon.couponId) ?? null
}

/** 남은 수량이 계속 바뀌므로 캐시하지 않는다. */
export async function getEventCoupons(eventId: number): Promise<EventCoupon[] | null> {
  return serverGet(`/api/events/${eventId}/coupons`, z.array(eventCouponSchema))
}

export async function getMyPoints(page = 0): Promise<PointPage | null> {
  return serverGet(`/api/users/point/me?page=${page}&size=20`, pointPageSchema, { auth: true })
}

export async function getMyTier(): Promise<UserTier | null> {
  return serverGet('/api/users/tier/me', userTierSchema, { auth: true })
}

export async function getReviews(productId: string, page = 0): Promise<ReviewPage | null> {
  return serverGet(
    `/api/reviews?productId=${encodeURIComponent(productId)}&page=${page}&size=20`,
    reviewPageSchema,
    { revalidate: 30 },
  )
}

export async function getMyDeliveries(page = 0): Promise<DeliveryPage | null> {
  return serverGet(`/api/deliveries/me?page=${page}&size=10`, deliveryPageSchema, { auth: true })
}

export async function getDelivery(deliveryId: number): Promise<DeliveryDetail | null> {
  return serverGet(`/api/deliveries/${deliveryId}`, deliveryDetailSchema, { auth: true })
}

export async function getDeliveryTracking(deliveryId: number): Promise<TrackingHistory[] | null> {
  return serverGet(`/api/deliveries/${deliveryId}/tracking`, z.array(trackingHistorySchema), { auth: true })
}
