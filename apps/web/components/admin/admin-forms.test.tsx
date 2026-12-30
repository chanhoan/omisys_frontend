import '@testing-library/jest-dom/vitest'

import type { Product } from '@omi/api'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdminAction } from './admin-action'
import { leafCategories } from './category-select'
import { CouponForm } from './coupon-form'
import { EventForm } from './event-form'
import { InvoiceForm } from './invoice-form'
import { PreorderForm } from './preorder-form'
import { ProductForm } from './product-form'

const push = vi.fn()
const refresh = vi.fn()
const show = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }))
vi.mock('../toast', () => ({ useToast: () => ({ show }) }))

const categories = [{ categoryId: 1, name: '의류', subCategories: [{ categoryId: 11, name: '아우터' }] }, { categoryId: 2, name: '가방' }]
const product: Product = {
  productId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', categoryId: 11, brandName: 'OMI', mainColor: '검정', size: 'M', productName: '코트',
  originalPrice: 90000, discountedPrice: 81000, discountPercent: 10, stock: 5, description: '설명',
  originImgUrl: 'https://cdn/a.png', thumbnailImgUrl: 'https://cdn/a.png', detailImgUrl: 'https://cdn/b.png',
  limitCountPerUser: 0, averageRating: 0, reviewCount: 0, salesCount: 0, public: true, soldout: false, deleted: false,
  tags: ['COUPON'], createdAt: '2026-12-30T00:00:00',
}

const reply = (status = 200, message: string | null = null) => vi.fn(async () => new Response(JSON.stringify({ message, data: null }), { status }))
const sent = (index = 0) => vi.mocked(fetch).mock.calls[index] as [string, RequestInit]
const sentJson = () => JSON.parse(String(sent()[1].body)) as Record<string, unknown>
const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const submit = (name: string) => fireEvent.submit(screen.getByRole('button', { name }).closest('form') as HTMLFormElement)

describe('admin forms', () => {
  beforeEach(() => { push.mockClear(); refresh.mockClear(); show.mockClear(); vi.stubGlobal('fetch', reply()) })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('offers only the categories a product can belong to', () => {
    expect(leafCategories(categories)).toEqual([{ id: 11, name: '의류 › 아우터' }, { id: 2, name: '가방' }])
  })

  it('keeps the current images when a product is edited without new files', async () => {
    render(<ProductForm categories={categories} product={product} />)
    type('재고', '9')
    fireEvent.click(screen.getByLabelText('스토어에 공개'))
    submit('저장')

    await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/products?categoryId=11'))
    const [url, init] = sent()
    const body = init.body as FormData
    expect([url, init.method]).toEqual(['/api/products', 'PATCH'])
    expect((body.get('productImg') as File).size).toBe(0)
    expect((body.get('detailImg') as File).size).toBe(0)
    const request = body.get('request') as File
    expect(request.type).toBe('application/json')
    const text = await new Promise((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsText(request) })
    expect(JSON.parse(String(text))).toMatchObject({ productId: product.productId, isPublic: false, categoryId: 11, stock: 9, discountPercent: 10, tags: ['COUPON'] })
  })

  it('refuses a new product without images and an image over the server limit', () => {
    render(<ProductForm categories={categories} />)
    for (const [label, value] of [['상품 이름', '코트'], ['브랜드', 'OMI'], ['색상', '검정'], ['사이즈', 'M'], ['설명', '설명']] as const) type(label, value)
    submit('저장')
    expect(screen.getByRole('alert')).toHaveTextContent('대표 이미지를 선택하세요.')

    cleanup()
    render(<ProductForm categories={categories} product={product} />)
    const big = new File([new Uint8Array(1024 * 1024 + 1)], 'big.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText(/대표 이미지/), { target: { files: [big] } })
    submit('저장')
    expect(screen.getByRole('alert')).toHaveTextContent('1MB 이하')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('shows the server message and stays on the form when saving fails', async () => {
    vi.stubGlobal('fetch', reply(404, '카테고리를 찾을 수 없습니다.'))
    render(<ProductForm categories={categories} product={product} />)
    submit('저장')
    expect(await screen.findByRole('alert')).toHaveTextContent('카테고리를 찾을 수 없습니다.')
    expect(push).not.toHaveBeenCalled()
  })

  it('sends coupon dates with a time zone and leaves empty limits out', async () => {
    render(<CouponForm events={[{ id: 7, title: '새해', content: '' }]} />)
    type('쿠폰 이름', '새해 쿠폰'); type('할인 값', '10'); type('수량', '100')
    type('시작', '2027-01-01T00:00'); type('종료', '2027-01-31T00:00')
    submit('쿠폰 등록')

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(sent()[0]).toBe('/api/coupons/event')
    expect(sentJson()).toEqual({
      name: '새해 쿠폰', type: 'EVENT', discountType: 'PRICE', discountValue: 10, minBuyPrice: null, maxDiscountPrice: null,
      quantity: 100, startDate: new Date('2027-01-01T00:00').toISOString(), endDate: new Date('2027-01-31T00:00').toISOString(), eventId: 7,
    })
  })

  it('refuses a coupon over 100 percent or with reversed dates', () => {
    render(<CouponForm events={[{ id: 7, title: '새해', content: '' }]} />)
    type('쿠폰 이름', '쿠폰'); type('할인 방식', 'PERCENTAGE'); type('할인 값', '101')
    submit('쿠폰 등록')
    expect(screen.getByRole('alert')).toHaveTextContent('100%를 넘을 수 없습니다')
    type('할인 값', '10'); type('시작', '2027-02-01T00:00'); type('종료', '2027-01-01T00:00')
    submit('쿠폰 등록')
    expect(screen.getByRole('alert')).toHaveTextContent('종료일은 시작일보다 늦어야 합니다.')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('creates an event only when it is complete', async () => {
    render(<EventForm />)
    submit('이벤트 등록')
    expect(screen.getByRole('alert')).toHaveTextContent('제목과 내용을 입력하세요.')
    type('제목', '새해'); type('내용', '할인'); type('시작', '2027-01-01T00:00'); type('종료', '2027-01-02T00:00')
    submit('이벤트 등록')
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(sentJson()).toEqual({ title: '새해', content: '할인', imgUrl: null, startAt: '2027-01-01T00:00', endAt: '2027-01-02T00:00' })
  })

  it('creates a pre-order for the chosen product', async () => {
    render(<PreorderForm productId={product.productId} productName="코트" stock={5} />)
    type('제목', '코트 예약'); type(/예약 수량/, '4'); type('예약 시작', '2027-01-01T00:00')
    type('예약 종료', '2027-01-02T00:00'); type('발송 예정', '2027-01-10T00:00')
    submit('사전예약 등록')
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(screen.getByLabelText(/예약 수량/)).toHaveAttribute('max', '4')
    expect(sentJson()).toMatchObject({ productId: product.productId, availableQuantity: 4, releaseDateTime: '2027-01-10T00:00' })
  })

  it('registers an invoice through the delivery endpoint', async () => {
    render(<InvoiceForm deliveryId={3} />)
    submit('송장 등록')
    expect(screen.getByRole('alert')).toHaveTextContent('송장 번호를 입력하세요.')
    type('배송 3 송장 번호', ' 1234 ')
    submit('송장 등록')
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(sent()).toEqual(['/api/deliveries/3/invoice?courier=CJ_LOGISTICS&invoiceNumber=1234', { method: 'PATCH' }])
  })
})

describe('AdminAction', () => {
  beforeEach(() => { refresh.mockClear(); show.mockClear() })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })
  const action = <AdminAction description="설명" label="삭제" method="DELETE" success="삭제했습니다." title="삭제할까요?" url="/api/events/1" />

  it('sends nothing until it is confirmed', async () => {
    vi.stubGlobal('fetch', reply())
    render(action)
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
    expect(fetch).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('button', { name: '삭제' }).at(-1) as HTMLElement)
    await waitFor(() => expect(show).toHaveBeenCalledWith('삭제했습니다.'))
    expect(sent()).toEqual(['/api/events/1', { method: 'DELETE' }])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.each([[403, '권한이 없습니다'], [202, '접속자가 많아']])('keeps the dialog open and explains a %s', async (status, message) => {
    vi.stubGlobal('fetch', reply(status))
    render(action)
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
    fireEvent.click(screen.getAllByRole('button', { name: '삭제' }).at(-1) as HTMLElement)
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(show).not.toHaveBeenCalled()
  })
})
