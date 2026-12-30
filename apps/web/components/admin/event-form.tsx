'use client'

import { type FormEvent } from 'react'

import { FormErrorBox } from '../form-error-box'
import { jsonRequest, useAdminMutation } from './use-admin-mutation'

export function EventForm() {
  const { run, pending, error, setError } = useAdminMutation()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const text = (name: string) => String(data.get(name) ?? '').trim()
    // 서버는 이벤트 본문을 검증하지 않으므로 여기서 막지 않으면 빈 이벤트가 저장된다.
    if (!text('title') || !text('content')) { setError('제목과 내용을 입력하세요.'); return }
    if (text('startAt') >= text('endAt')) { setError('종료일은 시작일보다 늦어야 합니다.'); return }
    const saved = await run('/api/events', jsonRequest('POST', {
      title: text('title'),
      content: text('content'),
      imgUrl: text('imgUrl') || null,
      startAt: text('startAt'),
      endAt: text('endAt'),
    }), '이벤트를 등록했습니다.')
    if (saved) form.reset()
  }

  return (
    <form className="admin-form" onSubmit={handleSubmit}>
      {error ? <FormErrorBox>{error}</FormErrorBox> : null}
      <label>제목<input maxLength={100} name="title" required type="text" /></label>
      <label>이미지 주소<input name="imgUrl" placeholder="https://" type="url" /></label>
      <label>시작<input name="startAt" required type="datetime-local" /></label>
      <label>종료<input name="endAt" required type="datetime-local" /></label>
      <label className="is-wide">내용<textarea name="content" required rows={4} /></label>
      <div className="form-actions is-wide"><button className="button dark" disabled={pending} type="submit">{pending ? '등록 중…' : '이벤트 등록'}</button></div>
    </form>
  )
}
