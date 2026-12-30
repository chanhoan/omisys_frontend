import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TabBar } from './tab-bar'

let pathname = '/'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))
vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))

function renderAt(path: string) {
  pathname = path
  render(<TabBar />)
}

describe('TabBar', () => {
  afterEach(cleanup)

  it('links to the five main areas', () => {
    renderAt('/')

    expect(screen.getByRole('navigation', { name: '주요 메뉴' })).toBeInTheDocument()
    expect(screen.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['홈', '/'], ['스토어', '/shop'], ['프리오더', '/preorder'], ['검색', '/search'], ['내 정보', '/account'],
    ])
  })

  it.each([['/', '홈'], ['/shop', '스토어'], ['/account/orders', '내 정보']])('marks only the current tab on %s', (path, label) => {
    renderAt(path)

    const current = screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current.map((link) => link.textContent)).toEqual([label])
  })

  it.each(['/products/abc', '/checkout', '/checkout/result', '/queue', '/login', '/signup'])('is hidden on %s', (path) => {
    renderAt(path)

    expect(screen.queryByRole('navigation')).toBeNull()
  })
})
