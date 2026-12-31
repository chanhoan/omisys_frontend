import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }))

import SignupPage from './page'

describe('SignupPage', () => {
  afterEach(cleanup)

  it('hands next to the form', async () => {
    render(await SignupPage({ searchParams: Promise.resolve({ next: '/checkout' }) }))
    expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login?next=%2Fcheckout')
  })
})
