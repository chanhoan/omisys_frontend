'use client'

import { apiResponseSchema, orderDetailSchema, type OrderDetail } from '@omi/api'
import { formatWon } from '@omi/domain'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import { orderBadgeClass, orderGroup, orderStateLabel } from '../lib/order-state'
import { sessionFetch } from '../lib/session'
import { CheckIcon, CloseIcon, InfoIcon } from './icons'
import { PayOrderButton } from './order-actions'
import { Sentences } from './sentences'

const RETRY_MS = 2000
const MAX_ATTEMPTS = 6

const confirmedSentences = ['결제가 확인되었습니다.', '배송 상태는 주문 상세에서 볼 수 있습니다.'] as const
const failSentences = ['결제가 취소되었거나 승인되지 않았습니다.'] as const
const retrySentences = [...failSentences, '주문 후 30분 안에는 다시 결제할 수 있습니다.'] as const
const cancelledSentences = ['이 주문은 결제할 수 없습니다.', '사용한 쿠폰과 포인트는 돌려드립니다.'] as const
const checkingSentences = ['결제사 응답을 확인하는 중입니다.', '이 화면을 닫지 말아주세요.'] as const
const delayedSentences = ['결제 확인이 늦어지고 있습니다.', '다시 결제하지 말고 주문 내역에서 상태를 확인해주세요.'] as const

async function readOrder(orderId: number): Promise<OrderDetail | null> {
  try {
    const response = await sessionFetch(`/api/orders/${orderId}`)
    if (response.status !== 200) return null
    const parsed = apiResponseSchema(orderDetailSchema).safeParse(await response.json())
    return parsed.success ? parsed.data.data : null
  } catch {
    return null
  }
}

interface CheckoutResultProps { status?: string; orderId?: string; reason?: string }

/**
 * 결제사에서 돌아오는 첫 요청에는 SameSite=Strict 인증 쿠키가 없다. 그래서 화면을 먼저 그리고 주문은
 * 브라우저가 조회한다. 주소의 status 는 누구나 바꿀 수 있으므로 완료 여부는 서버의 주문 상태로만 정한다.
 */
export function CheckoutResult({ status, orderId, reason }: CheckoutResultProps) {
  const numericOrderId = Number(orderId)
  const validOrderId = Number.isInteger(numericOrderId) && numericOrderId > 0 ? numericOrderId : null
  const returnedOk = status === 'success' && validOrderId !== null
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [gaveUp, setGaveUp] = useState(false)
  const [looked, setLooked] = useState(false)

  useEffect(() => {
    if (validOrderId === null) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    async function check(attempt: number) {
      const found = await readOrder(validOrderId as number)
      if (cancelled) return
      if (found) setOrder(found)
      setLooked(true)
      const foundGroup = found ? orderGroup(found.orderState) : null
      const settled = foundGroup !== null && foundGroup !== 'pending'
      if (settled || !returnedOk) return
      if (attempt >= MAX_ATTEMPTS) { setGaveUp(true); return }
      timer = setTimeout(() => { void check(attempt + 1) }, RETRY_MS)
    }

    void check(1)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [returnedOk, validOrderId])

  const group = order ? orderGroup(order.orderState) : null
  const confirmed = order !== null && group !== null && group !== 'pending' && group !== 'cancelled'
  const orderHref = validOrderId === null ? '/account/orders' : `/account/orders/${validOrderId}`

  if (order !== null && group === 'cancelled') {
    return (
      <section aria-live="polite" className="result-page">
        <div className="result-mark is-fail"><CloseIcon /></div>
        <h1>취소된 주문입니다</h1>
        <p><Sentences sentences={cancelledSentences} /></p>
        <dl className="result-card">
          <div><dt>주문번호</dt><dd>#{order.orderNo ?? order.orderId}</dd></div>
          <div><dt>주문 상태</dt><dd><span className={orderBadgeClass(order.orderState)}>{orderStateLabel(order.orderState)}</span></dd></div>
        </dl>
        <div className="result-actions">
          <Link className="button dark" href="/shop">스토어 보기</Link>
          <Link className="button ghost" href={orderHref}>주문 상세 보기</Link>
        </div>
      </section>
    )
  }

  if (returnedOk && !confirmed) {
    return (
      <section aria-live="polite" className="result-page">
        {gaveUp ? <div className="state-icon" style={{ margin: '0 auto 20px' }}><InfoIcon /></div> : <div className="app-spinner" style={{ margin: '0 auto 22px' }} />}
        <h1>{gaveUp ? '결제를 확인하고 있습니다' : '결제 결과를 확인하고 있습니다'}</h1>
        <p><Sentences sentences={gaveUp ? delayedSentences : checkingSentences} /></p>
        <dl className="result-card"><div><dt>주문번호</dt><dd>#{order?.orderNo ?? orderId}</dd></div></dl>
        {gaveUp ? <div className="result-actions">
          <Link className="button dark" href={orderHref}>주문 상세 보기</Link>
          <Link className="button ghost" href="/support">고객지원</Link>
        </div> : null}
      </section>
    )
  }

  if (confirmed) {
    return (
      <section aria-live="polite" className="result-page">
        <div className="result-mark"><CheckIcon /></div>
        <h1>주문이 완료되었습니다</h1>
        <p><Sentences sentences={confirmedSentences} /></p>
        <dl className="result-card">
          <div><dt>주문번호</dt><dd>#{order.orderNo ?? order.orderId}</dd></div>
          {order.totalRealAmount != null ? <div><dt>결제 금액</dt><dd>{formatWon(order.totalRealAmount)}</dd></div> : null}
          {order.totalQuantity != null ? <div><dt>주문 수량</dt><dd>{order.totalQuantity}개</dd></div> : null}
          <div><dt>주문 상태</dt><dd><span className={orderBadgeClass(order.orderState)}>{orderStateLabel(order.orderState)}</span></dd></div>
        </dl>
        <div className="result-actions">
          <Link className="button dark" href={orderHref}>주문 상세 보기</Link>
          <Link className="button ghost" href="/shop">계속 쇼핑하기</Link>
        </div>
      </section>
    )
  }

  // 이미 취소된 주문에 재결제를 안내하지 않도록, 조회가 끝나기 전에는 말하지 않는다.
  const canRetry = validOrderId === null || group === 'pending' || (looked && order === null)

  return (
    <section aria-live="polite" className="result-page">
      <div className="result-mark is-fail"><CloseIcon /></div>
      <h1>결제가 완료되지 않았습니다</h1>
      <p><Sentences sentences={canRetry ? retrySentences : failSentences} /></p>
      <dl className="result-card">
        {orderId ? <div><dt>주문번호</dt><dd>#{order?.orderNo ?? orderId}</dd></div> : null}
        <div><dt>상태</dt><dd><span className="status-badge status-failed">결제 실패</span></dd></div>
        {reason ? <div><dt>사유</dt><dd>{reason}</dd></div> : null}
      </dl>
      <div className="result-actions">
        {order && group === 'pending' ? <PayOrderButton label="다시 결제하기" orderId={order.orderId} /> : null}
        <Link className={`button ${group === 'pending' ? 'ghost' : 'dark'}`} href={orderHref}>{validOrderId === null ? '주문 내역 보기' : '주문 상세 보기'}</Link>
        <Link className="button ghost" href="/shop">계속 쇼핑하기</Link>
      </div>
    </section>
  )
}
