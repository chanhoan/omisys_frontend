'use client'

import { safeNextPath } from '@omi/api'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'

import { refreshSession, SESSION_EXPIRED_EVENT, sessionIssuedAt } from '../lib/session'

// 서버의 access 토큰 수명은 1시간이다. 서버 렌더는 스스로 갱신할 수 없으므로(refresh 쿠키의 경로가
// /api/auth 다) 만료 전에 미리 갱신한다.
const RENEW_AFTER_MS = 55 * 60_000
const JUST_ISSUED_MS = 60_000

/** 토큰이 만료돼 서버가 비로그인으로 그린 화면을 갱신 뒤 다시 그리고, 갱신할 수 없으면 로그인으로 보낸다. */
export function SessionKeeper({ signedOut }: { signedOut: boolean }) {
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    const issuedAt = sessionIssuedAt()
    if (issuedAt === null) return
    const age = Date.now() - issuedAt
    const atLogin = pathname === '/login'
    if (!atLogin && age <= RENEW_AFTER_MS && !(signedOut && age > JUST_ISSUED_MS)) return

    let cancelled = false
    void refreshSession(issuedAt).then((outcome) => {
      if (cancelled || outcome !== 'renewed') return
      // 라우터는 비로그인 때 받은 로그인 리다이렉트를 기억하므로 로그인 화면에서는 문서째 옮긴다.
      if (atLogin) window.location.replace(safeNextPath(new URLSearchParams(window.location.search).get('next')))
      else router.refresh()
    })
    return () => { cancelled = true }
  }, [pathname, router, signedOut])

  useEffect(() => {
    function toLogin() {
      const { pathname: path, search } = window.location
      router.push(`/login?${new URLSearchParams({ next: path + search }).toString()}`)
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, toLogin)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, toLogin)
  }, [router])

  return null
}
