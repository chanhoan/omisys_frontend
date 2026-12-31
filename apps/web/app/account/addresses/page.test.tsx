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

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('../../../components/toast', () => ({ useToast: () => ({ show: vi.fn() }) }))

describe('AddressesPage list', () => {
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  async function show(addresses: unknown[]) {
    server.getCurrentUser.mockResolvedValue({ username: 'kim' })
    server.getAddresses.mockResolvedValue(addresses)
    render(await AddressesPage())
  }

  const address = { recipient: '김민준', phoneNumber: '010-0000-0000', zipcode: '04524', address: '세종대로 1  101호' }

  it('lists saved addresses and marks the default one', async () => {
    await show([{ ...address, id: 1, alias: '집', isDefault: true }, { ...address, id: 2, alias: null, isDefault: false }])
    const [home, other] = screen.getAllByRole('listitem')
    expect(home).toHaveTextContent('집 기본 배송지')
    expect(home).toHaveTextContent('(04524) 세종대로 1 101호')
    expect(other).toHaveTextContent('김민준')
    expect(other).not.toHaveTextContent('기본 배송지')
    expect(screen.queryByText('등록된 배송지가 없습니다')).toBeNull()
  })

  it('invites the first address when there is none', async () => {
    await show([])
    expect(screen.getByText('등록된 배송지가 없습니다')).toBeVisible()
    expect(screen.getByRole('heading', { name: '배송지 추가' })).toBeVisible()
  })
})
