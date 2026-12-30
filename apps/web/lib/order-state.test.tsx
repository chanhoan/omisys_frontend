import { orderDetailSchema, orderSchema } from '@omi/api'
import { describe, expect, it } from 'vitest'

import { orderGroup, orderNotice, orderStateLabel } from './order-state'

// 백엔드 OrderState.java 의 이름과 설명. 응답에는 설명이 실린다.
const WIRE = [
  ['결제 대기중', 'PENDING_PAYMENT', 'pending'],
  ['주문 완료', 'COMPLETED', 'paid'],
  ['배송 준비중', 'READY_FOR_SHIPMENT', 'shipping'],
  ['배송중', 'SHIPPING', 'shipping'],
  ['배송 완료', 'DELIVERED', 'delivered'],
  ['구매 확정', 'PURCHASE_CONFIRMED', 'confirmed'],
  ['주문 취소', 'CANCELED', 'cancelled'],
] as const

describe('order state on the wire', () => {
  it.each(WIRE)('reads "%s" as %s', (wire, code, group) => {
    const list = orderSchema.parse({ orderId: 1, orderState: wire, orderDate: '2026-12-30T00:00:00' })
    const detail = orderDetailSchema.parse({ orderId: 1, orderState: wire })

    expect(list.orderState).toBe(code)
    expect(detail.orderState).toBe(code)
    expect(orderGroup(code)).toBe(group)
  })

  it('tells a failed payment apart when guiding the shopper', () => {
    const failed = orderDetailSchema.parse({ orderId: 1, orderState: '결제 대기중', payment: { state: 'FAILED', amount: 100 } })
    expect(orderNotice(failed.orderState, failed.payment?.state)?.[0]).toBe('지난 결제가 완료되지 않았습니다. 다시 결제해주세요.')
    expect(orderNotice('PENDING_PAYMENT', 'PENDING')?.[0]).toBe('아직 결제하지 않은 주문입니다.')
    expect(orderNotice('CANCELED', 'FAILED')?.[1]).toContain('환불할 금액이 없습니다')
    expect(orderNotice('CANCELED', null)?.[1]).toContain('3~5 영업일')
    expect(orderNotice('SHIPPING', 'PAYMENT')).toBeNull()
  })

  it('keeps codes and unknown values as they are', () => {
    expect(orderDetailSchema.parse({ orderId: 1, orderState: 'SHIPPING' }).orderState).toBe('SHIPPING')
    expect(orderDetailSchema.parse({ orderId: 1, orderState: '새 상태' }).orderState).toBe('새 상태')
    expect(orderStateLabel('새 상태')).toBe('새 상태')
  })
})
