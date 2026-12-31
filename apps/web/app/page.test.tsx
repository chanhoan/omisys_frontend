import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import { catalogProducts } from '@omi/domain'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
const server = vi.hoisted(() => ({ getProducts: vi.fn(), getCurrentUser: vi.fn(), getMyTier: vi.fn(), getMyCoupons: vi.fn(), getEvents: vi.fn(), getCategories: vi.fn() }))
vi.mock('../lib/server-fetch', () => ({ ...server, admitted: (_path: string, work: Promise<unknown>) => work, unlessWaiting: (work: Promise<unknown>) => work }))

import HomePage from './page'

async function showMember(endsInMs: number) {
  server.getCurrentUser.mockResolvedValue({ username: 'kim', point: 0 })
  server.getMyCoupons.mockResolvedValue({ totalElements: 1, content: [{ couponId: 1, discountType: 'PRICE', discountValue: 1000, endDate: new Date(Date.now() + endsInMs).toISOString() }] })
  render(await HomePage())
}

describe('HomePage member benefits', () => {
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  it('announces the expiry without a tier restriction or invented tier', async () => {
    await showMember(3 * 86_400_000 - 1000)
    expect(screen.getByRole('status')).toHaveTextContent('1,000원 쿠폰이 3일 후 만료됩니다.')
    expect(screen.getByRole('status')).not.toHaveTextContent('전용')
    expect(screen.queryByText('MEMBER')).toBeNull()
    expect(screen.getByText('-')).toBeVisible()
  })

  it('says today for a coupon with no days left', async () => {
    await showMember(-1000)
    expect(screen.getByRole('status')).toHaveTextContent('1,000원 쿠폰이 오늘 만료됩니다.')
  })
})

vi.mock('../components/cart-provider', () => ({ useCart: () => ({ state: { items: [] } }) }))

describe('HomePage sections', () => {
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  const products = { content: catalogProducts.slice(0, 2) }
  const show = async () => render(await HomePage())

  it('shows guests the new products and no member summary', async () => {
    server.getProducts.mockResolvedValue(products)
    await show()
    expect(screen.getByRole('heading', { name: '새로 나온 제품.' })).toBeVisible()
    expect(screen.getByRole('link', { name: `${catalogProducts[1].productName} 상품 보기` })).toBeInTheDocument()
    expect(screen.queryByText('사용 가능 쿠폰')).toBeNull()
  })

  it('shows members their benefits and the continue rail', async () => {
    server.getProducts.mockResolvedValue(products)
    server.getCurrentUser.mockResolvedValue({ username: 'kim', point: 1500 })
    server.getMyTier.mockResolvedValue({ tier: '아이언' })
    server.getMyCoupons.mockResolvedValue({ totalElements: 0, content: [] })
    await show()
    expect(screen.getByRole('heading', { name: '이어서 보기.' })).toBeVisible()
    expect(screen.getByText('아이언')).toBeVisible()
    expect(screen.getByText('1,500 P')).toBeVisible()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it.each([
    [null, '제품을 불러오지 못했습니다', '다시 시도'],
    [{ content: [] }, '아직 공개된 제품이 없습니다', '스토어 보기'],
  ])('tells a failed product read from an empty store (%o)', async (page, title, action) => {
    server.getProducts.mockResolvedValue(page)
    await show()
    expect(screen.getByText(title)).toBeVisible()
    expect(screen.getByRole('link', { name: action })).toBeVisible()
  })

  it('leaves ended events out', async () => {
    server.getEvents.mockResolvedValue({ content: [
      { id: 1, title: '끝난 행사', endAt: '2000-01-01T00:00:00' },
      { id: 2, title: '진행 행사', endAt: '2999-01-01T00:00:00' },
      { id: 3, title: '상시 행사' },
    ] })
    await show()
    expect(screen.queryByText('끝난 행사')).toBeNull()
    expect(screen.getByRole('link', { name: '진행 행사' })).toHaveAttribute('href', '/events/2')
    expect(screen.getByRole('link', { name: '상시 행사' })).toBeVisible()
  })

  it('shows tiles only for categories the server has', async () => {
    server.getCategories.mockResolvedValue([{ categoryId: 1, name: '의류', subCategories: [{ categoryId: 11, name: '티셔츠' }] }])
    await show()
    expect(screen.getByRole('link', { name: '티셔츠' })).toHaveAttribute('href', '/shop?categoryId=11')
    expect(screen.queryByRole('link', { name: '아우터' })).toBeNull()
    expect(screen.queryByRole('link', { name: '가방' })).toBeNull()
  })
})
