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
})
