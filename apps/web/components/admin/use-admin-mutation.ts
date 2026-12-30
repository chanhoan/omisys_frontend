'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { sessionMutate } from '../../lib/session'
import { useToast } from '../toast'

/** 관리자 변경 요청 하나를 보낸다. 성공하면 목록을 다시 읽고 true 를, 실패하면 error 를 채우고 false 를 돌려준다. */
export function useAdminMutation() {
  const router = useRouter()
  const { show } = useToast()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function run(url: string, init: RequestInit, success: string): Promise<boolean> {
    setPending(true)
    setError('')
    try {
      const response = await sessionMutate(url, init)
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { message?: string } | null
        throw new Error(payload?.message ?? (response.status === 403 ? '이 작업을 할 권한이 없습니다.' : '요청을 처리하지 못했습니다.'))
      }
      show(success)
      router.refresh()
      return true
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '요청을 처리하지 못했습니다.')
      return false
    } finally {
      setPending(false)
    }
  }

  return { run, pending, error, setError }
}

export function jsonRequest(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}
