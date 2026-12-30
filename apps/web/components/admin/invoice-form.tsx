'use client'

import { type FormEvent } from 'react'

import { COURIERS } from '../../lib/delivery-state'
import { useAdminMutation } from './use-admin-mutation'

export function InvoiceForm({ deliveryId }: { deliveryId: number }) {
  const { run, pending, error, setError } = useAdminMutation()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const invoiceNumber = String(data.get('invoiceNumber')).trim()
    if (!invoiceNumber) { setError('송장 번호를 입력하세요.'); return }
    const params = new URLSearchParams({ courier: String(data.get('courier')), invoiceNumber })
    await run(`/api/deliveries/${deliveryId}/invoice?${params.toString()}`, { method: 'PATCH' }, '송장을 등록했습니다. 주문 상태에는 잠시 후 반영됩니다.')
  }

  return (
    <form className="admin-inline-form" onSubmit={handleSubmit}>
      <select aria-label={`배송 ${deliveryId} 택배사`} name="courier">
        {Object.entries(COURIERS).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </select>
      <input aria-label={`배송 ${deliveryId} 송장 번호`} name="invoiceNumber" placeholder="송장 번호" required type="text" />
      <button className="button dark small" disabled={pending} type="submit">{pending ? '등록 중…' : '송장 등록'}</button>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </form>
  )
}
