'use client'

import { useRouter } from 'next/navigation'
import { type ReactNode, useState } from 'react'

import { resolveCheckoutUrl } from '../lib/checkout-url'
import { CANCELLABLE_ORDER_STATES } from '../lib/order-state'
import { sessionMutate } from '../lib/session'
import { ConfirmDialog } from './confirm-dialog'
import { Sentences } from './sentences'
import { useToast } from './toast'
import { usePageRestore } from './use-page-restore'

const PAY_FAILURE = '결제 페이지를 열지 못했습니다. 잠시 후 다시 시도해주세요.'

/** 결제 주소는 만료되므로 저장하지 않고 누를 때마다 새로 받는다. */
export function PayOrderButton({ orderId, label = '결제하기', small = false }: { orderId: number; label?: string; small?: boolean }) {
  const router = useRouter()
  const { show } = useToast()
  const [pending, setPending] = useState(false)

  usePageRestore(() => {
    setPending(false)
    router.refresh()
  })

  async function handlePay() {
    setPending(true)
    try {
      const response = await sessionMutate(`/api/orders/${orderId}/checkout`, { method: 'POST' })
      const payload = await response.json().catch(() => null) as { message?: string; data?: { checkoutUrl?: string } } | null
      if (!response.ok) throw new Error(payload?.message ?? PAY_FAILURE)
      if (!payload?.data?.checkoutUrl) throw new Error(PAY_FAILURE)
      window.location.assign(resolveCheckoutUrl(payload.data.checkoutUrl, window.location.origin))
    } catch (caught) {
      show(caught instanceof Error ? caught.message : PAY_FAILURE)
      setPending(false)
      // 그 사이 결제됐거나 자동 취소된 주문이면 바뀐 상태를 보여준다.
      router.refresh()
    }
  }

  return <button className={`button dark${small ? ' small' : ''}`} disabled={pending} onClick={handlePay} type="button">{pending ? '결제 페이지 여는 중…' : label}</button>
}

interface OrderPatchProps {
  url: string
  label: string
  title: string
  description: ReactNode
  success: string
  failure: string
  destructive?: boolean
}

function OrderPatch({ url, label, title, description, success, failure, destructive = false }: OrderPatchProps) {
  const router = useRouter()
  const { show } = useToast()
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)

  async function handleConfirm() {
    setPending(true)
    try {
      const response = await sessionMutate(url, { method: 'PATCH' })
      const payload = await response.json().catch(() => null) as { message?: string } | null
      if (!response.ok) throw new Error(payload?.message ?? failure)
      show(success)
      setConfirming(false)
      router.refresh()
    } catch (caught) {
      show(caught instanceof Error ? caught.message : failure)
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <button className={`button ${destructive ? 'ghost' : 'dark'}`} disabled={pending} onClick={() => setConfirming(true)} type="button">{label}</button>
      <ConfirmDialog
        cancelLabel="닫기"
        confirmLabel={label}
        description={description}
        destructive={destructive}
        onCancel={() => { if (!pending) setConfirming(false) }}
        onConfirm={handleConfirm}
        open={confirming}
        pending={pending}
        title={title}
      />
    </>
  )
}

interface OrderActionsProps { orderId: number; orderNo?: string | null; orderState: string }

// 고객 경로는 취소만 노출한다. `DELETE /api/orders/{orderId}` 도 존재하지만, 주문을 지우면
// 취소 이력이 사라져 배송·정산 추적이 끊긴다. 삭제는 관리자 기능으로 남긴다.
export function OrderActions({ orderId, orderNo, orderState }: OrderActionsProps) {
  return (
    <>
      {orderState === 'PENDING_PAYMENT' ? <PayOrderButton orderId={orderId} /> : null}
      {orderState === 'DELIVERED' ? (
        <OrderPatch
          description={<Sentences sentences={['상품을 잘 받으셨다면 구매를 확정해주세요.', '확정하면 리뷰를 쓸 수 있고, 되돌릴 수 없습니다.']} />}
          failure="구매를 확정하지 못했습니다."
          label="구매 확정"
          success="구매를 확정했습니다. 리뷰를 남길 수 있습니다."
          title="구매를 확정할까요?"
          url={`/api/orders/${orderId}/purchase-confirm`}
        />
      ) : null}
      {CANCELLABLE_ORDER_STATES.has(orderState) ? (
        <OrderPatch
          description={<Sentences sentences={[
            `#${orderNo ?? orderId} 주문이 취소되고 재고가 복구됩니다.`,
            '사용한 쿠폰과 포인트는 함께 반환됩니다.',
            '취소한 주문은 되돌릴 수 없습니다.',
          ]} />}
          destructive
          failure="주문을 취소하지 못했습니다."
          label="주문 취소"
          success="주문이 취소되었습니다."
          title="주문을 취소할까요?"
          url={`/api/orders/${orderId}/cancel`}
        />
      ) : null}
    </>
  )
}
