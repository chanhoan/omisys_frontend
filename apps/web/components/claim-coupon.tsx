'use client'

import { apiResponseSchema, couponPageSchema, eventCouponSchema } from '@omi/api'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { MY_COUPONS_PATH } from '../lib/coupon'
import { SessionExpiredError, sessionFetch } from '../lib/session'
import { clearQueuedIntent } from './queue-intent-store'

const CHECK_INTERVAL_MS = 1000
const MAX_CHECKS = 10

type View =
  | { kind: 'idle'; message?: string }
  | { kind: 'checking' | 'received' | 'sold-out' | 'unconfirmed' }

const MESSAGES = {
  checking: '발급 확인 중입니다.',
  received: '쿠폰을 받았습니다.',
  'sold-out': '모두 소진되었습니다.',
  unconfirmed: '아직 발급을 확인하지 못했습니다. 잠시 후 쿠폰함에서 확인해주세요.',
} as const

// 아래 두 조회는 실패하면 "모름"으로 본다. 모르는 것을 받음이나 매진으로 알리지 않기 위해서다.
async function ownsCoupon(couponId: number): Promise<boolean> {
  try {
    const response = await sessionFetch(MY_COUPONS_PATH)
    if (response.status !== 200) return false
    const parsed = apiResponseSchema(couponPageSchema).safeParse(await response.json())
    return parsed.success && parsed.data.data.content.some((coupon) => coupon.couponId === couponId)
  } catch {
    return false
  }
}

async function isSoldOut(eventId: number, couponId: number): Promise<boolean> {
  try {
    const response = await sessionFetch(`/api/events/${eventId}/coupons`)
    if (response.status !== 200) return false
    const parsed = apiResponseSchema(eventCouponSchema.array()).safeParse(await response.json())
    return parsed.success && parsed.data.data.some((coupon) => coupon.couponId === couponId && coupon.remainingQuantity <= 0)
  } catch {
    return false
  }
}

interface ClaimCouponProps { eventId: number; couponId: number; couponName: string; remaining: number; blocked: string | null }

/** 받기 요청의 200 은 접수일 뿐이고 매진이나 중복이어도 온다. 쿠폰함에 들어온 것을 보고 나서만 받았다고 알린다. */
export function ClaimCoupon({ eventId, couponId, couponName, remaining, blocked }: ClaimCouponProps) {
  const router = useRouter()
  const [view, setView] = useState<View>({ kind: 'idle' })
  const leftRef = useRef(false)
  const eventPath = encodeURIComponent(`/events/${eventId}`)

  useEffect(() => {
    leftRef.current = false
    return () => { leftRef.current = true }
  }, [])

  async function confirm() {
    for (let check = 0; check < MAX_CHECKS; check += 1) {
      await new Promise((resolve) => { setTimeout(resolve, CHECK_INTERVAL_MS) })
      if (leftRef.current) return
      if (await ownsCoupon(couponId)) return finish('received')
    }
    if (!await isSoldOut(eventId, couponId)) return finish('unconfirmed')
    // 마지막 한 장을 방금 이 회원이 받았을 수도 있다.
    finish(await ownsCoupon(couponId) ? 'received' : 'sold-out')
  }

  function finish(kind: 'received' | 'sold-out' | 'unconfirmed') {
    if (leftRef.current) return
    setView({ kind })
    router.refresh()
  }

  async function handleClaim() {
    setView({ kind: 'checking' })
    try {
      const response = await sessionFetch(`/api/coupons/event/${couponId}`, { method: 'POST' })
      if (response.status === 401) { router.push(`/login?next=${eventPath}`); return }
      if (response.status === 202) {
        // 접수되지 않았다. 대기 화면이 대신 보내면 접수를 완료로 알리므로, 차례가 되면 돌아와 다시 누르게 한다.
        clearQueuedIntent()
        router.push(`/queue?next=${eventPath}`)
        return
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { message?: string } | null
        setView({ kind: 'idle', message: payload?.message ?? '쿠폰을 받지 못했습니다. 잠시 후 다시 시도해주세요.' })
        return
      }
    } catch (caught) {
      // 세션이 끝났으면 SessionKeeper 가 로그인으로 보낸다.
      const message = caught instanceof SessionExpiredError ? caught.message : '응답을 받지 못했습니다. 쿠폰함을 먼저 확인해주세요.'
      setView({ kind: 'idle', message })
      return
    }
    await confirm()
  }

  const message = view.kind === 'idle' ? view.message ?? blocked ?? `${remaining.toLocaleString('ko-KR')}장 남았습니다.` : MESSAGES[view.kind]
  const label = view.kind === 'checking' ? '확인 중' : view.kind === 'received' ? '받기 완료' : '쿠폰 받기'

  return (
    <div className="claim-coupon">
      <button
        aria-label={label === '쿠폰 받기' ? `쿠폰 받기: ${couponName}` : undefined}
        className="button dark small"
        disabled={blocked !== null || view.kind !== 'idle'}
        onClick={handleClaim}
        type="button"
      >{label}</button>
      <p role="status">{message}</p>
      {view.kind === 'received' || view.kind === 'unconfirmed' ? <Link className="more-link" href="/account/benefits">쿠폰함 보기</Link> : null}
    </div>
  )
}
