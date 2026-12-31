import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
vi.mock('../../components/logout-button', () => ({ LogoutButton: () => null }))
vi.mock('../../components/toast-button', () => ({ ToastButton: () => null }))
const server = vi.hoisted(() => ({ getCurrentUser: vi.fn(), getMyTier: vi.fn(), getMyCoupons: vi.fn(), getOrders: vi.fn() }))
vi.mock('../../lib/server-fetch', () => ({ ...server, admitted: (_path: string, work: Promise<unknown>) => work, unlessWaiting: (work: Promise<unknown>) => work }))

import AccountPage from './page'

describe('AccountPage', () => {
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  it('keeps the return address on the signup link for guests', async () => {
    render(await AccountPage({ searchParams: Promise.resolve({}) }))
    expect(screen.getByRole('link', { name: '회원가입' })).toHaveAttribute('href', '/signup?next=/account')
  })

  it('shows no invented tier, renewal or accrual', async () => {
    server.getCurrentUser.mockResolvedValue({ username: 'kim', email: 'kim@example.com', point: 0 })
    render(await AccountPage({ searchParams: Promise.resolve({}) }))
    expect(screen.getByText('kim@example.com')).toBeVisible()
    expect(screen.queryByText(/SILVER|매월|적립/)).toBeNull()
  })

  it('shows the tier the server sends', async () => {
    server.getCurrentUser.mockResolvedValue({ username: 'kim', point: 0 })
    server.getMyTier.mockResolvedValue({ tier: '아이언' })
    render(await AccountPage({ searchParams: Promise.resolve({}) }))
    expect(screen.getByText('아이언 등급')).toBeVisible()
    expect(screen.queryByText(/SILVER/)).toBeNull()
  })
})

describe('AccountPage states', () => {
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  async function show(role?: string, orderStates: string[] = [], expired?: string) {
    server.getCurrentUser.mockResolvedValue({ username: 'kim', point: 0, role })
    server.getOrders.mockResolvedValue({ content: orderStates.map((orderState) => ({ orderState })) })
    render(await AccountPage({ searchParams: Promise.resolve({ expired }) }))
  }

  it('counts only orders still in progress', async () => {
    await show(undefined, ['PENDING_PAYMENT', 'COMPLETED', 'SHIPPING', 'DELIVERED', 'PURCHASE_CONFIRMED', 'CANCELED', 'UNKNOWN'])
    expect(screen.getByText('진행 중 주문').parentElement).toHaveTextContent('3건')
  })

  it.each(['ROLE_ADMIN', 'ROLE_MANAGER'])('links %s to the admin screen', async (role) => {
    await show(role)
    expect(screen.getByRole('link', { name: '관리자 화면' })).toHaveAttribute('href', '/admin')
  })

  it('hides the admin link from members', async () => {
    await show('ROLE_USER')
    expect(screen.queryByRole('link', { name: '관리자 화면' })).toBeNull()
  })

  it('asks for a new login when the session has expired', async () => {
    await show(undefined, [], '1')
    expect(screen.getByRole('link', { name: '다시 로그인' })).toHaveAttribute('href', '/login?next=/account')
    expect(screen.queryByText('진행 중 주문')).toBeNull()
  })

  it('shows signed-out visitors the login gate instead of account data', async () => {
    render(await AccountPage({ searchParams: Promise.resolve({}) }))
    expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login?next=/account')
    expect(screen.queryByText('보유 포인트')).toBeNull()
  })
})
