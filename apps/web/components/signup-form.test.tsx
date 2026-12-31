import '@testing-library/jest-dom/vitest'

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const router = { replace: vi.fn() }
vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

import { SignupForm } from './signup-form'

function signUp(nextPath?: string) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: null }), { status: 200 })))
  render(<SignupForm nextPath={nextPath} />)
  fireEvent.change(screen.getByLabelText(/^아이디/), { target: { value: 'kim123' } })
  fireEvent.change(screen.getByLabelText(/^이메일/), { target: { value: 'kim@example.com' } })
  fireEvent.change(screen.getByLabelText(/^닉네임/), { target: { value: '김민준' } })
  fireEvent.change(screen.getByLabelText(/^비밀번호/), { target: { value: 'passw0rd!' } })
  fireEvent.click(screen.getByRole('button', { name: '가입하기' }))
}

const next = '/products/x?reviewPage=1&a=2'

describe('SignupForm', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals() })

  it('keeps the return address, with its own query, through to login', async () => {
    signUp(next)
    expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute('href', `/login?next=${encodeURIComponent(next)}`)
    await waitFor(() => expect(router.replace).toHaveBeenCalledOnce())
    const target = new URL(router.replace.mock.calls[0][0], 'http://localhost')
    expect(target.pathname).toBe('/login')
    expect(target.searchParams.get('joined')).toBe('1')
    expect(target.searchParams.get('next')).toBe(next)
  })

  it('goes to login with only the joined flag without a return address', async () => {
    signUp()
    expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login')
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login?joined=1'))
  })
})
