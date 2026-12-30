import '@testing-library/jest-dom/vitest'

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ToastProvider, useToast } from './toast'

const onAction = vi.fn()

function Triggers() {
  const { show } = useToast()
  return <>
    <button onClick={() => show('알림')} type="button">plain</button>
    <button onClick={() => show('니트 삭제됨', { label: '실행 취소', onAction })} type="button">action</button>
  </>
}

const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    render(<ToastProvider><Triggers /></ToastProvider>)
  })
  afterEach(() => { cleanup(); vi.useRealTimers(); onAction.mockClear() })

  it('dismisses a plain toast after 3s', () => {
    fireEvent.click(screen.getByText('plain'))
    advance(2999)
    expect(screen.getByRole('status')).toHaveTextContent('알림')
    advance(1)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('keeps a toast with an action for 6s', () => {
    fireEvent.click(screen.getByText('action'))
    advance(5999)
    expect(screen.getByRole('status')).toHaveTextContent('니트 삭제됨')
    advance(1)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('runs the action once and dismisses the toast', () => {
    fireEvent.click(screen.getByText('action'))
    fireEvent.click(screen.getByRole('button', { name: '실행 취소' }))

    expect(onAction).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
