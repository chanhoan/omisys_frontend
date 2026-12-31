import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
const server = vi.hoisted(() => ({ getCurrentUser: vi.fn(), getAddresses: vi.fn(), getPreorders: vi.fn() }))
vi.mock('../../lib/server-fetch', () => ({ ...server, admitted: (_path: string, work: Promise<unknown>) => work, unlessWaiting: (work: Promise<unknown>) => work }))

import PreorderPage from './page'

describe('PreorderPage', () => {
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  it('keeps the return address on the signup link for guests', async () => {
    server.getCurrentUser.mockResolvedValue(null)
    render(await PreorderPage({ searchParams: Promise.resolve({ gate: '1' }) }))
    expect(screen.getByRole('link', { name: '회원가입' })).toHaveAttribute('href', '/signup?next=/preorder')
  })
})
