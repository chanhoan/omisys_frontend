import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/orders', redirect: vi.fn() }))
vi.mock('../../lib/server-fetch', () => ({ admitted: (_: string, work: Promise<unknown>) => work, getCurrentUser: vi.fn(), serverGet: vi.fn() }))

import AdminLayout from '../../app/admin/layout'
import { pageNumber } from '../../lib/admin-fetch'
import { getCurrentUser } from '../../lib/server-fetch'
import { AdminList } from './admin-list'

const open = async (role?: string) => {
  vi.mocked(getCurrentUser).mockResolvedValue(role ? { userId: 1, username: 'a', role } : null)
  render(await AdminLayout({ children: <p>관리 내용</p> }))
}

describe('admin access', () => {
  afterEach(cleanup)

  it.each(['ROLE_ADMIN', 'ROLE_MANAGER'])('opens for %s', async (role) => {
    await open(role)
    expect(screen.getByText('관리 내용')).toBeVisible()
    expect(screen.getByRole('link', { name: '주문' })).toHaveAttribute('aria-current', 'page')
  })

  it('shows nothing to a shopper or a guest', async () => {
    await open('ROLE_USER')
    expect(screen.queryByText('관리 내용')).not.toBeInTheDocument()
    expect(screen.getByText('관리자만 볼 수 있습니다')).toBeVisible()
    cleanup()
    await open()
    expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login?next=/admin')
  })
})

describe('AdminList', () => {
  afterEach(cleanup)
  const list = (page: React.ComponentProps<typeof AdminList>['page']) => render(
    <AdminList columns={['번호']} empty="없습니다" label="목록" page={page} params={{ state: 'SHIPPING', userId: undefined }} path="/admin/x"><tr><td>1</td></tr></AdminList>,
  )

  it('tells a failed read apart from an empty list', () => {
    list(null)
    expect(screen.getByText('목록을 불러오지 못했습니다')).toBeVisible()
    cleanup()
    list({ content: [], number: 0, totalPages: 0 })
    expect(screen.getByText('없습니다')).toBeVisible()
  })

  it('keeps filters while paging', () => {
    list({ content: [1], number: 1, totalPages: 3 })
    expect(screen.getByRole('link', { name: '다음 페이지' })).toHaveAttribute('href', '/admin/x?page=2&state=SHIPPING')
    expect(screen.getByRole('link', { name: '이전 페이지' })).toHaveAttribute('href', '/admin/x?page=0&state=SHIPPING')
  })

  it('reads page numbers safely', () => {
    expect([undefined, '-1', 'x', '2'].map(pageNumber)).toEqual([0, 0, 0, 2])
  })
})
