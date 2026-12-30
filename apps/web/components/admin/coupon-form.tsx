'use client'

import type { EventItem } from '@omi/api'
import { type FormEvent } from 'react'

import { FormErrorBox } from '../form-error-box'
import { jsonRequest, useAdminMutation } from './use-admin-mutation'

export function CouponForm({ events }: { events: readonly EventItem[] }) {
  const { run, pending, error, setError } = useAdminMutation()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const text = (name: string) => String(data.get(name) ?? '').trim()
    const optional = (name: string) => text(name) ? Number(text(name)) : null
    if (!text('name')) { setError('쿠폰 이름을 입력하세요.'); return }
    if (text('discountType') === 'PERCENTAGE' && Number(text('discountValue')) > 100) { setError('할인율은 100%를 넘을 수 없습니다.'); return }
    if (text('startDate') >= text('endDate')) { setError('종료일은 시작일보다 늦어야 합니다.'); return }
    const saved = await run('/api/coupons/event', jsonRequest('POST', {
      name: text('name'),
      type: 'EVENT',
      discountType: text('discountType'),
      discountValue: Number(text('discountValue')),
      minBuyPrice: optional('minBuyPrice'),
      maxDiscountPrice: optional('maxDiscountPrice'),
      quantity: Number(text('quantity')),
      // 쿠폰 기간은 Timestamp 라 시간대가 붙은 값을 보내야 고른 시각이 그대로 저장된다.
      startDate: new Date(text('startDate')).toISOString(),
      endDate: new Date(text('endDate')).toISOString(),
      eventId: Number(text('eventId')),
    }), '쿠폰을 등록했습니다.')
    if (saved) form.reset()
  }

  return (
    <form className="admin-form" onSubmit={handleSubmit}>
      {error ? <FormErrorBox>{error}</FormErrorBox> : null}
      <label>이벤트
        <select name="eventId" required>{events.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
      </label>
      <label>쿠폰 이름<input maxLength={100} name="name" required type="text" /></label>
      <label>할인 방식
        <select name="discountType"><option value="PRICE">금액(원)</option><option value="PERCENTAGE">비율(%)</option></select>
      </label>
      <label>할인 값<input min={1} name="discountValue" required step={1} type="number" /></label>
      <label>최소 구매 금액<input min={0} name="minBuyPrice" step={1} type="number" /></label>
      <label>최대 할인 금액<input min={0} name="maxDiscountPrice" step={1} type="number" /></label>
      <label>수량<input min={1} name="quantity" required step={1} type="number" /></label>
      <label>시작<input name="startDate" required type="datetime-local" /></label>
      <label>종료<input name="endDate" required type="datetime-local" /></label>
      <div className="form-actions is-wide"><button className="button dark" disabled={pending} type="submit">{pending ? '등록 중…' : '쿠폰 등록'}</button></div>
    </form>
  )
}
