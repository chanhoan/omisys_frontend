'use client'

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useState,
} from 'react'

interface ToastAction {
  label: string
  onAction: () => void
}

interface ToastMessage {
  id: number
  text: string
  action?: ToastAction
}

interface ToastContextValue {
  show: (text: string, action?: ToastAction) => void
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined)

let nextId = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const show = useCallback((text: string, action?: ToastAction) => {
    const id = ++nextId
    setToasts((prev) => [...prev, { id, text, action }])
    // 누를 것이 있는 알림은 읽고 반응할 시간을 더 준다.
    setTimeout(() => dismiss(id), action ? 6000 : 3000)
  }, [dismiss])

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div aria-live="polite" className="toast-container">
        {toasts.map((t) => (
          <div className="toast" key={t.id} role="status">
            {t.text}
            {t.action ? <button onClick={() => { dismiss(t.id); t.action?.onAction() }} type="button">{t.action.label}</button> : null}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
