import '@testing-library/jest-dom/vitest'

import { render, screen } from '@testing-library/react'
import { catalogProducts, formatWon } from '@omi/domain'
import { describe, expect, it } from 'vitest'

import { ProductShowcase } from './product-showcase'

describe('ProductShowcase', () => {
  it('renders the lead product as a single hero with purchase actions', () => {
    render(<ProductShowcase products={catalogProducts.slice(0, 3)} />)
    const hero = catalogProducts[0]

    // 데스크톱 패널과 모바일 카드에 한 번씩 있고, CSS 가 한쪽만 보여준다.
    expect(screen.getAllByText(hero.productName)).toHaveLength(2)
    expect(screen.getAllByText(formatWon(hero.discountedPrice))).toHaveLength(2)
    expect(screen.getByRole('link', { name: '스토어 보기' })).toHaveAttribute('href', '/shop')
    expect(screen.getByRole('link', { name: /신상품 살펴보기/ })).toHaveAttribute('href', '/shop?sort=newest')
    expect(screen.getByText('이번 시즌 신상품을 만나보세요.')).toBeInTheDocument()
    expect(screen.queryByText(/드롭 04|먼저/)).toBeNull()
  })
})
