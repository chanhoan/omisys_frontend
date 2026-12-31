import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
const server = vi.hoisted(() => ({ getCurrentUser: vi.fn(), getAddresses: vi.fn() }))
vi.mock('../../../lib/server-fetch', () => ({ ...server, admitted: (_path: string, work: Promise<unknown>) => work, unlessWaiting: (work: Promise<unknown>) => work }))

import AddressesPage from './page'

describe('AddressesPage', () => {
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  it('keeps the return address on the signup link for guests', async () => {
    render(await AddressesPage())
    expect(screen.getByRole('link', { name: '회원가입' })).toHaveAttribute('href', '/signup?next=/account/addresses')
  })
})
