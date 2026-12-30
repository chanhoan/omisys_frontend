// 백엔드 주문 상태값은 두 계열이 섞여 있다(PENDING/PAID/... 와 PENDING_PAYMENT/COMPLETED/...).
// 시안의 6개 필터와 5개 배지에 맞추려면 양쪽을 같은 그룹으로 접어야 한다.
export type OrderGroup = 'pending' | 'paid' | 'shipping' | 'delivered' | 'confirmed' | 'cancelled'

const GROUPS: Record<OrderGroup, readonly string[]> = {
  pending: ['PENDING', 'PENDING_PAYMENT', 'WAITING'],
  paid: ['PAID', 'COMPLETED'],
  shipping: ['SHIPPING', 'PREPARING', 'READY_FOR_SHIPMENT', 'IN_TRANSIT'],
  delivered: ['DELIVERED'],
  confirmed: ['PURCHASE_CONFIRMED'],
  cancelled: ['CANCELLED', 'CANCELED', 'REFUNDED', 'FAILED'],
}

export const ORDER_FILTERS = [
  { key: 'all', label: '전체' },
  { key: 'pending', label: '결제 대기' },
  { key: 'paid', label: '결제 완료' },
  { key: 'shipping', label: '배송 중' },
  { key: 'delivered', label: '배송 완료' },
  { key: 'confirmed', label: '구매 확정' },
  { key: 'cancelled', label: '취소·환불' },
] as const

const LABELS: Record<OrderGroup, string> = {
  pending: '결제 대기',
  paid: '결제 완료',
  shipping: '배송 중',
  delivered: '배송 완료',
  confirmed: '구매 확정',
  cancelled: '주문 취소',
}

/** 주문 상세 맨 위에 보여줄 안내. 결제가 실패로 닫힌 주문은 나간 돈이 없으므로 환불 얘기를 하지 않는다. */
export function orderNotice(orderState: string, paymentState?: string | null): readonly string[] | null {
  const unpaid = paymentState === 'FAILED'
  switch (orderGroup(orderState)) {
    case 'pending': return [
      unpaid ? '지난 결제가 완료되지 않았습니다. 다시 결제해주세요.' : '아직 결제하지 않은 주문입니다.',
      '주문 후 30분 안에 결제하지 않으면 자동으로 취소됩니다.',
    ]
    case 'cancelled': return ['취소된 주문입니다.', unpaid
      ? '결제되지 않은 주문이라 환불할 금액이 없습니다.'
      : '결제한 금액이 있다면 카드사에 따라 환불까지 3~5 영업일이 걸릴 수 있습니다.']
    default: return null
  }
}

export function orderGroup(state: string): OrderGroup | null {
  const upper = state.toUpperCase()
  for (const [group, states] of Object.entries(GROUPS) as [OrderGroup, readonly string[]][]) {
    if (states.includes(upper)) return group
  }
  return null
}

export function orderStateLabel(state: string): string {
  const group = orderGroup(state)
  return group ? LABELS[group] : state
}

export function orderBadgeClass(state: string): string {
  const group = orderGroup(state)
  return `status-badge status-${group ?? state.toLowerCase()}`
}

// 백엔드가 취소를 받아 주는 상태. SOURCE: ../omisys Order.validateOrderUpdate
export const CANCELLABLE_ORDER_STATES: ReadonlySet<string> = new Set(['PENDING_PAYMENT', 'COMPLETED'])

/** 관리자용. 고객 화면은 여러 상태를 한 그룹으로 접지만 관리자는 서버 상태를 그대로 구분해야 한다. */
export const ORDER_STATE_NAMES: Readonly<Record<string, string>> = {
  PENDING_PAYMENT: '결제 대기',
  COMPLETED: '결제 완료',
  READY_FOR_SHIPMENT: '배송 준비',
  SHIPPING: '배송 중',
  DELIVERED: '배송 완료',
  PURCHASE_CONFIRMED: '구매 확정',
  CANCELED: '주문 취소',
}
