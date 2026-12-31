import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../components/login-form', () => ({ LoginForm: () => null }))

import LoginPage from './page'

const show = async (params: { next?: string; joined?: string }) => render(await LoginPage({ searchParams: Promise.resolve(params) }))

describe('LoginPage', () => {
  afterEach(cleanup)

  it('says where login leads after signing up', async () => {
    await show({ joined: '1', next: '/checkout' })
    expect(screen.getByRole('status')).toHaveTextContent('가입이 끝났습니다.로그인하면 보던 화면으로 돌아갑니다.')
  })

  it('just asks to log in when there is no return address', async () => {
    await show({ joined: '1' })
    expect(screen.getByRole('status')).toHaveTextContent('가입이 끝났습니다.로그인해 주세요.')
  })

  it('shows no notice or tier perk on an ordinary visit', async () => {
    await show({})
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByText(/GOLD|선공개/)).toBeNull()
  })
})
