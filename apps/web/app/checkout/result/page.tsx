import type { Metadata } from 'next'

import { CheckoutResult } from '../../../components/checkout-result'

export const metadata: Metadata = { title: '주문 결과' }

interface Props {
  searchParams: Promise<{ status?: string; orderId?: string; reason?: string }>
}

export default async function CheckoutResultPage({ searchParams }: Props) {
  const { status, orderId, reason } = await searchParams
  return <CheckoutResult orderId={orderId} reason={reason} status={status} />
}
