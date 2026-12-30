import {
  adminDeliveryPageSchema,
  adminOrderPageSchema,
  adminProductPageSchema,
  couponPageSchema,
  eventPageSchema,
  preorderPageSchema,
  productDetailSchema,
  type Product,
} from '@omi/api'

import { serverGet } from './server-fetch'

// 관리자는 방금 바꾼 값을 바로 확인해야 하므로 공개 조회와 달리 캐시하지 않는다.
const PAGE_SIZE = 20
const auth = { auth: true } as const

/** 화면을 가리는 용도다. 권한은 백엔드가 요청마다 다시 확인한다. */
export function isAdminRole(role: string | undefined): boolean {
  return role === 'ROLE_ADMIN' || role === 'ROLE_MANAGER'
}

export function pageNumber(value: string | undefined): number {
  const page = Number(value)
  return Number.isInteger(page) && page > 0 ? page : 0
}

function query(page: number, filters: Record<string, string | undefined> = {}): string {
  const params = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) })
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
  return params.toString()
}

export const getAdminOrders = (page: number, state?: string) =>
  serverGet(`/api/orders/all?${query(page, { state })}`, adminOrderPageSchema, auth)

export const getAdminDeliveries = (page: number, filters: { state?: string; userId?: string }) =>
  serverGet(`/api/deliveries/all?${query(page, filters)}`, adminDeliveryPageSchema, auth)

export const getAdminProducts = (page: number, categoryId: string) =>
  serverGet(`/api/products?${query(page, { categoryId })}`, adminProductPageSchema, auth)

export async function getAdminProduct(productId: string): Promise<Product | null> {
  const detail = await serverGet(`/api/products/detail/${encodeURIComponent(productId)}`, productDetailSchema, auth)
  return detail?.product ?? null
}

export const getAdminEvents = (page: number) =>
  serverGet(`/api/events?${query(page, { sort: 'id,desc' })}`, eventPageSchema, auth)

export const getAdminCoupons = (page: number) =>
  serverGet(`/api/coupons?${query(page, { sort: 'id,desc' })}`, couponPageSchema, auth)

export const getAdminPreorders = (page: number) =>
  serverGet(`/api/preorders/search?${query(page)}`, preorderPageSchema, auth)
