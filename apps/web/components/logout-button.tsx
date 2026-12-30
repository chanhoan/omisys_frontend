'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { clearSession } from '../lib/session'
import { useCart } from './cart-provider'

export function LogoutButton({ className = 'button small ghost' }: { className?: string }) {
  const router = useRouter()
  const { syncSession } = useCart()
  const [pending, setPending] = useState(false)

  async function handleLogout() {
    setPending(true)
    try {
      await fetch('/api/auth/sign-out', { method: 'POST' })
    } finally {
      clearSession()
      await syncSession()
      setPending(false)
      router.push('/')
      router.refresh()
    }
  }

  return (
    <button
      className={className}
      disabled={pending}
      onClick={handleLogout}
      type="button"
    >
      {pending ? '로그아웃 중' : '로그아웃'}
    </button>
  )
}
