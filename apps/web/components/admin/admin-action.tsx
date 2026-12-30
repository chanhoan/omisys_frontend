'use client'

import { useState } from 'react'

import { ConfirmDialog } from '../confirm-dialog'
import { useAdminMutation } from './use-admin-mutation'

interface AdminActionProps {
  url: string
  method: 'PATCH' | 'DELETE'
  label: string
  title: string
  description: string
  success: string
  destructive?: boolean
}

/** 확인을 받은 뒤 본문 없는 요청 하나를 보내는 버튼. */
export function AdminAction({ url, method, label, title, description, success, destructive }: AdminActionProps) {
  const { run, pending, error, setError } = useAdminMutation()
  const [open, setOpen] = useState(false)

  return (
    <>
      <button className="button ghost small" onClick={() => { setError(''); setOpen(true) }} type="button">{label}</button>
      <ConfirmDialog
        cancelLabel="닫기"
        confirmLabel={label}
        description={error ? <span role="alert">{error}</span> : description}
        destructive={destructive}
        onCancel={() => { if (!pending) setOpen(false) }}
        onConfirm={async () => { if (await run(url, { method }, success)) setOpen(false) }}
        open={open}
        pending={pending}
        title={title}
      />
    </>
  )
}
