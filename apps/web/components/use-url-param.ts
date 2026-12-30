'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useOptimistic, useTransition } from 'react'

/** 주소의 값 하나를 바꾼다. 서버 응답을 기다리지 않고 고른 값을 바로 돌려주고, 기다리는 동안 pending 이 참이다. */
export function useUrlParam(param: string, defaultValue: string) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()
  const [value, setOptimisticValue] = useOptimistic(searchParams.get(param) ?? defaultValue)

  function select(next: string) {
    const params = new URLSearchParams(searchParams.toString())
    if (next === defaultValue) params.delete(param); else params.set(param, next)
    params.delete('page')
    const query = params.toString()
    startTransition(() => {
      setOptimisticValue(next)
      router.push(query ? `${pathname}?${query}` : pathname)
    })
  }

  return { value, select, pending }
}
