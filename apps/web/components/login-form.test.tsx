import '@testing-library/jest-dom/vitest'

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }
const syncSession = vi.fn(async () => true)
const show = vi.fn()
vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('./cart-provider', () => ({ useCart: () => ({ syncSession }) }))
vi.mock('./toast', () => ({ useToast: () => ({ show }) }))

import { markSession, sessionIssuedAt } from '../lib/session'
import { LoginForm } from './login-form'
import { LogoutButton } from './logout-button'

function signIn(status: number) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: null }), { status })))
  render(<LoginForm nextPath="/#next" />)
  fireEvent.change(screen.getByLabelText('아이디'), { target: { value: 'kim' } })
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'password1' } })
  fireEvent.click(screen.getByRole('button', { name: '로그인' }))
}

describe('session boundary', () => {
  beforeEach(() => { window.localStorage.clear(); window.history.replaceState(null, '', '/'); vi.clearAllMocks() })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('moves the guest cart and opens the requested page after login', async () => {
    signIn(200)
    await waitFor(() => expect(window.location.hash).toBe('#next'))
    expect(syncSession).toHaveBeenCalledOnce()
    expect(sessionIssuedAt()).not.toBeNull()
  })

  it('goes to the cart with a notice when some items could not be moved', async () => {
    syncSession.mockResolvedValueOnce(false)
    signIn(200)
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/cart'))
    expect(show).toHaveBeenCalledWith(expect.stringContaining('옮기지 못했습니다'))
  })

  it('does not start a session on wrong credentials', async () => {
    signIn(401)
    expect(await screen.findByRole('alert')).toHaveTextContent('아이디 또는 비밀번호')
    expect(sessionIssuedAt()).toBeNull()
  })

  it('carries the return address to the signup page', () => {
    render(<LoginForm nextPath="/products/x?reviewPage=1&a=2" />)
    expect(screen.getByRole('link', { name: '회원가입' })).toHaveAttribute('href', '/signup?next=%2Fproducts%2Fx%3FreviewPage%3D1%26a%3D2')
  })

  it('links to the plain signup page without a return address', () => {
    render(<LoginForm />)
    expect(screen.getByRole('link', { name: '회원가입' })).toHaveAttribute('href', '/signup')
  })

  it('forgets the session and resyncs the cart on logout', async () => {
    markSession()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })))
    render(<LogoutButton />)
    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/'))
    expect(sessionIssuedAt()).toBeNull()
    expect(syncSession).toHaveBeenCalledOnce()
  })
})
