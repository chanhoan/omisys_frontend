'use client'

import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

export interface ConfirmDialogProps {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
  pending?: boolean
  destructive?: boolean
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  pending = false,
  destructive = false,
}: ConfirmDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null)
  const confirmButtonRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    if (!open) return undefined

    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    cancelButtonRef.current?.focus()

    return () => previousFocusRef.current?.focus()
  }, [open])

  if (!open) return null

  // 모바일 시트는 확인 버튼이 위다. CSS 로 뒤집으면 포커스 순서가 어긋나므로 DOM 순서를 바꾼다.
  const isSheet = window.matchMedia?.('(max-width:900px)').matches ?? false

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && !pending) onCancel()
    if (event.key !== 'Tab' || pending) return

    const [first, last] = isSheet
      ? [confirmButtonRef.current, cancelButtonRef.current]
      : [cancelButtonRef.current, confirmButtonRef.current]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }

  const cancelButton = (
    <button className="button ghost" disabled={pending} key="cancel" onClick={onCancel} ref={cancelButtonRef} type="button">
      {cancelLabel}
    </button>
  )
  const confirmButton = (
    <button className={`button ${destructive ? 'danger' : 'dark'}`} disabled={pending} key="confirm" onClick={onConfirm} ref={confirmButtonRef} type="button">
      {confirmLabel}
    </button>
  )

  return createPortal(
    <div
      className="dialog-scrim"
      onClick={(event) => { if (!destructive && !pending && event.target === event.currentTarget) onCancel() }}
    >
      <div
        aria-describedby={descriptionId}
        aria-labelledby={titleId}
        aria-modal="true"
        className="dialog"
        onKeyDown={handleKeyDown}
        role="dialog"
      >
        <h2 id={titleId}>{title}</h2>
        <p id={descriptionId}>{description}</p>
        <div className="dialog-actions">
          {isSheet ? [confirmButton, cancelButton] : [cancelButton, confirmButton]}
        </div>
      </div>
    </div>,
    document.body,
  )
}
