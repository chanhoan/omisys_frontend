import type { Preorder } from '@omi/api'

export type PreorderPhase = 'open' | 'scheduled' | 'closed'

/** 서버는 기간이 지나도 상태를 바꾸지 않으므로 상태와 예약 기간을 함께 본다. */
export function preorderState(preorder: Pick<Preorder, 'state' | 'startDateTime' | 'endDateTime'>, now = new Date()): PreorderPhase {
  if (preorder.state !== 'OPEN_FOR_ORDER' && preorder.state !== 'INITIALIZED') return 'closed'
  if (preorder.endDateTime && new Date(preorder.endDateTime) <= now) return 'closed'
  if (preorder.state === 'INITIALIZED' || (preorder.startDateTime && new Date(preorder.startDateTime) > now)) return 'scheduled'
  return 'open'
}
