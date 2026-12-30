'use client'

import { type FormEvent } from 'react'

import { FormErrorBox } from '../form-error-box'
import { jsonRequest, useAdminMutation } from './use-admin-mutation'

interface PreorderFormProps { productId: string; productName: string; stock: number }

export function PreorderForm({ productId, productName, stock }: PreorderFormProps) {
  const { run, pending, error, setError } = useAdminMutation()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const text = (name: string) => String(data.get(name) ?? '').trim()
    if (!text('preOrderTitle')) { setError('제목을 입력하세요.'); return }
    if (text('startDateTime') >= text('endDateTime')) { setError('종료일은 시작일보다 늦어야 합니다.'); return }
    const saved = await run('/api/preorders', jsonRequest('POST', {
      productId,
      preOrderTitle: text('preOrderTitle'),
      startDateTime: text('startDateTime'),
      endDateTime: text('endDateTime'),
      releaseDateTime: text('releaseDateTime'),
      availableQuantity: Number(text('availableQuantity')),
    }), '사전예약을 등록했습니다. 예약을 받으려면 열기를 누르세요.')
    if (saved) form.reset()
  }

  return (
    <form className="admin-form" onSubmit={handleSubmit}>
      {error ? <FormErrorBox>{error}</FormErrorBox> : null}
      <p className="is-wide"><strong>{productName}</strong> · 재고 {stock}개</p>
      <label>제목<input name="preOrderTitle" required type="text" /></label>
      {/* 서버는 예약 수량이 재고보다 적을 때만 받는다. */}
      <label>예약 수량<input max={stock - 1} min={1} name="availableQuantity" required step={1} type="number" /><span className="field-hint">재고보다 적어야 합니다.</span></label>
      <label>예약 시작<input name="startDateTime" required type="datetime-local" /></label>
      <label>예약 종료<input name="endDateTime" required type="datetime-local" /></label>
      <label>발송 예정<input name="releaseDateTime" required type="datetime-local" /></label>
      <div className="form-actions is-wide"><button className="button dark" disabled={pending} type="submit">{pending ? '등록 중…' : '사전예약 등록'}</button></div>
    </form>
  )
}
