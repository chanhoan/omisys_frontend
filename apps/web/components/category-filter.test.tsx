import '@testing-library/jest-dom/vitest'

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { startTransition } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CategoryFilter } from './category-filter'
import { ChipFilter } from './chip-filter'

const navigation = vi.hoisted(() => ({ push: vi.fn(), query: '' }))

vi.mock('next/navigation', () => ({
  usePathname: () => '/shop',
  useRouter: () => ({ push: navigation.push }),
  useSearchParams: () => new URLSearchParams(navigation.query),
}))

const categories = [
  { categoryId: 1, name: '패션의류', subCategories: [{ categoryId: 11, name: '셔츠' }, { categoryId: 12, name: '니트' }] },
  { categoryId: 2, name: '기타', subCategories: [] },
]
const pressed = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed')

describe('CategoryFilter', () => {
  beforeEach(() => {
    navigation.push.mockReset()
    navigation.query = ''
    // jsdom 에는 dialog 의 여닫기가 없다.
    HTMLDialogElement.prototype.showModal = function showModal() { this.open = true }
    HTMLDialogElement.prototype.close = function close() { this.open = false }
  })
  afterEach(cleanup)

  it('opens the first sub category because products hang only on those', () => {
    render(<CategoryFilter categories={categories} />)
    expect(pressed('전체')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: '패션의류' }))
    expect(navigation.push).toHaveBeenLastCalledWith('/shop?categoryId=11')

    fireEvent.click(screen.getByRole('button', { name: '기타' }))
    expect(navigation.push).toHaveBeenLastCalledWith('/shop?categoryId=2')
  })

  it('marks the parent and sub category, and drops the page when switching', () => {
    navigation.query = 'categoryId=12&sort=price-low&page=3'
    render(<CategoryFilter categories={categories} resultText="8개 제품" />)

    expect([pressed('전체'), pressed('패션의류'), pressed('셔츠'), pressed('니트')]).toEqual(['false', 'true', 'false', 'true'])
    expect(screen.getByText('8개 제품')).toHaveAttribute('aria-live', 'polite')
    fireEvent.click(screen.getByRole('button', { name: '셔츠' }))
    expect(navigation.push).toHaveBeenLastCalledWith('/shop?categoryId=11&sort=price-low')
    fireEvent.click(screen.getByRole('button', { name: '전체' }))
    expect(navigation.push).toHaveBeenLastCalledWith('/shop?sort=price-low')
  })

  it('shows the choice at once while the list is still loading', async () => {
    let finish: () => void = () => {}
    // Next 라우터처럼 응답이 올 때까지 전환을 붙잡는다.
    navigation.push.mockImplementation(() => startTransition(() => new Promise<void>((resolve) => { finish = resolve })))
    const { container } = render(<CategoryFilter categories={categories} resultText="40개 제품" />)

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '기타' })) })
    expect(pressed('기타')).toBe('true')
    expect(container.firstChild).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('불러오는 중')).toBeVisible()
    await act(async () => { finish() })
    expect(container.firstChild).toHaveAttribute('aria-busy', 'false')
  })

  it('sorts from a separate sheet', () => {
    render(<CategoryFilter categories={categories} />)
    fireEvent.click(screen.getByRole('button', { name: '정렬: 인기순' }))
    const sheet = screen.getByRole('dialog', { name: '정렬' })
    expect(within(sheet).getByRole('button', { name: '인기순' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(within(sheet).getByRole('button', { name: '가격 낮은순' }))
    expect(navigation.push).toHaveBeenLastCalledWith('/shop?sort=price-low')
    expect(sheet).not.toHaveAttribute('open')

    fireEvent.click(screen.getByRole('button', { name: /^정렬:/ }))
    fireEvent.click(sheet)
    expect(sheet).not.toHaveAttribute('open')
  })
})

describe('ChipFilter', () => {
  afterEach(cleanup)

  it('marks the current chip and clears the parameter for the default', () => {
    navigation.query = 'state=paid'
    render(<ChipFilter items={[{ key: 'all', label: '전체' }, { key: 'paid', label: '결제 완료' }]} label="주문 상태" param="state" />)
    expect(pressed('결제 완료')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: '전체' }))
    expect(navigation.push).toHaveBeenLastCalledWith('/shop')
  })
})
