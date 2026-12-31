import '@testing-library/jest-dom/vitest'

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
const router = { replace: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))

import { QueueClient } from './queue-client'
import { clearQueuedIntent, getQueuedIntent, rememberQueueIntent } from './queue-intent-store'

function queueResponse(status: 202 | 200 | 410, data: object, retryAfter?: string) {
  return new Response(JSON.stringify({ statusName: status === 202 ? 'ACCEPTED' : 'OK', message: null, data }), {
    status,
    headers: retryAfter ? { 'Retry-After': retryAfter } : undefined,
  })
}

async function flushQueueRequest() {
  await act(async () => {
    for (let tick = 0; tick < 12; tick += 1) await Promise.resolve()
  })
}

describe('QueueClient', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    router.replace.mockClear()
    router.push.mockClear()
    clearQueuedIntent()
    rememberQueueIntent({
      method: 'POST',
      url: '/api/orders',
      body: '{"addressId":3}',
      idempotencyKey: 'order-key',
    })
  })

  afterEach(() => {
    cleanup()
    clearQueuedIntent()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('counts only the people ahead of the 1-based rank', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      queueResponse(202, { state: 'WAITING', rank: 5, retryAfterSeconds: 30 }),
    ))

    render(<QueueClient />)
    await flushQueueRequest()

    const ahead = screen.getByText('내 앞에').closest('[aria-live]')
    expect(ahead).toHaveTextContent('내 앞에4명')
    expect(ahead).toHaveAttribute('aria-live', 'polite')
    // 인원 숫자만 읽어준다. 화면 전체를 감싸면 바뀔 때마다 안내문까지 읽힌다.
    expect(ahead).not.toContainElement(screen.getByRole('heading', { level: 1 }))
    expect(screen.getByRole('progressbar', { name: '대기 진행률' })).toBeVisible()
  })

  it('drops the pending order only after the shopper confirms leaving', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(queueResponse(202, { state: 'WAITING', rank: 5, retryAfterSeconds: 30 })))
    render(<QueueClient />)
    await flushQueueRequest()

    fireEvent.click(screen.getByRole('button', { name: '대기 그만하기' }))
    fireEvent.click(screen.getByRole('button', { name: '계속 기다리기' }))
    expect(getQueuedIntent()).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '대기 그만하기' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '대기 그만하기' }))
    expect(getQueuedIntent()).toBeNull()
    expect(router.push).toHaveBeenCalledWith('/shop')
  })

  it('uses the longest server retry interval before polling again', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(queueResponse(202, { state: 'WAITING', rank: 5, retryAfterSeconds: 30 }, '40'))
      .mockResolvedValueOnce(queueResponse(410, { state: 'EXPIRED', rank: null, retryAfterSeconds: null })))

    render(<QueueClient />)

    await flushQueueRequest()
    expect(screen.getByText('거의 다 왔습니다')).toBeVisible()
    await act(() => vi.advanceTimersByTimeAsync(39_999))
    expect(fetch).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(screen.getByText('대기 순번이 만료되었습니다')).toBeVisible()
  })

  it('replays the in-memory request once when the queue is ready', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(queueResponse(200, { state: 'READY', rank: null, retryAfterSeconds: null }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ statusName: 'OK', message: 'Order created', data: { orderId: 1 } }), { status: 201 })))

    render(<QueueClient />)

    await flushQueueRequest()
    expect(screen.getByText('요청이 완료되었습니다')).toBeVisible()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenLastCalledWith('/api/orders', expect.objectContaining({
      method: 'POST',
      body: '{"addressId":3}',
      headers: expect.any(Headers),
    }))
    const [, options] = vi.mocked(fetch).mock.calls[1] ?? []
    expect(new Headers(options?.headers).get('Idempotency-Key')).toBe('order-key')
  })

  it('shows the downstream failure rather than treating it as another queue state', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(queueResponse(200, { state: 'READY', rank: null, retryAfterSeconds: null }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ statusName: 'CONFLICT', message: null, data: null }), { status: 409 })))

    render(<QueueClient />)
    await flushQueueRequest()

    expect(screen.getByText('요청을 처리하지 못했습니다')).toBeVisible()
    expect(screen.getByText('요청을 완료하지 못했습니다.')).toBeVisible()
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('moves on to payment when the replayed order returns a checkout URL', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(queueResponse(200, { state: 'READY', rank: null, retryAfterSeconds: null }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ statusName: 'CREATED', message: null, data: { orderId: 1, checkoutUrl: '#toss' } }), { status: 201 })))

    render(<QueueClient />)
    await flushQueueRequest()

    expect(window.location.hash).toBe('#toss')
    expect(screen.queryByText('요청이 완료되었습니다')).not.toBeInTheDocument()
    window.location.hash = ''
  })

  it('points to the order list when Back restores the page from the payment step', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(queueResponse(200, { state: 'READY', rank: null, retryAfterSeconds: null }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ statusName: 'CREATED', message: null, data: { orderId: 1, checkoutUrl: '#toss' } }), { status: 201 })))
    render(<QueueClient />)
    await flushQueueRequest()

    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: false }))
    expect(screen.getByText('주문을 처리하고 있습니다')).toBeVisible()

    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))
    expect(screen.getByText('주문 결과를 확인하지 못했습니다')).toBeVisible()
    expect(screen.getByRole('link', { name: '주문 내역 보기' })).toHaveAttribute('href', '/account/orders')
    expect(fetch).toHaveBeenCalledTimes(2)
    window.location.hash = ''
  })

  it('leaves a waiting queue alone when the page is restored', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(queueResponse(202, { state: 'WAITING', rank: 5, retryAfterSeconds: 30 })))
    render(<QueueClient />)
    await flushQueueRequest()

    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))
    expect(screen.getByText('거의 다 왔습니다')).toBeVisible()
  })

  it('keeps waiting with the same request when the replay is queued again', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(queueResponse(200, { state: 'READY', rank: null, retryAfterSeconds: null }))
      .mockResolvedValueOnce(queueResponse(202, { state: 'WAITING', rank: 4, retryAfterSeconds: 30 })))

    render(<QueueClient />)
    await flushQueueRequest()

    expect(screen.getByText('거의 다 왔습니다')).toBeVisible()
    expect(getQueuedIntent()).toMatchObject({ url: '/api/orders', idempotencyKey: 'order-key' })
  })

  it('does not resend an order whose response was lost', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(queueResponse(200, { state: 'READY', rank: null, retryAfterSeconds: null }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch')))

    render(<QueueClient />)
    await flushQueueRequest()

    expect(screen.getByText('주문 결과를 확인하지 못했습니다')).toBeVisible()
    expect(getQueuedIntent()).toBeNull()
  })

  it('takes a new place in line by resending the request after expiry', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(queueResponse(410, { state: 'EXPIRED', rank: null, retryAfterSeconds: null }))
      .mockResolvedValueOnce(queueResponse(202, { state: 'WAITING', rank: 40, retryAfterSeconds: 30 })))

    render(<QueueClient />)
    await flushQueueRequest()
    fireEvent.click(screen.getByRole('button', { name: '다시 대기하기' }))
    await flushQueueRequest()

    expect(fetch).toHaveBeenLastCalledWith('/api/orders', expect.objectContaining({ method: 'POST' }))
    expect(screen.getByText('내 앞에').parentElement).toHaveTextContent('내 앞에39명')
  })

  it('opens the page the shopper was waiting for', async () => {
    clearQueuedIntent()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(queueResponse(200, { state: 'READY', rank: null, retryAfterSeconds: null })))

    render(<QueueClient nextHref="/account/orders" />)
    await flushQueueRequest()

    expect(router.replace).toHaveBeenCalledWith('/account/orders')
  })

  it('uses the payload cadence when Retry-After is absent or shorter', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(queueResponse(202, { state: 'WAITING', rank: 12, retryAfterSeconds: 30 }, '12'))
      .mockResolvedValueOnce(queueResponse(410, { state: 'EXPIRED', rank: null, retryAfterSeconds: null })))

    render(<QueueClient />)
    await flushQueueRequest()

    await act(() => vi.advanceTimersByTimeAsync(29_999))
    expect(fetch).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(screen.getByText('대기 순번이 만료되었습니다')).toBeVisible()
  })

  it('surfaces an invalid queue response without replaying the intent', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      queueResponse(200, { state: 'WAITING', rank: 3, retryAfterSeconds: 30 }),
    ))

    render(<QueueClient />)
    await flushQueueRequest()

    expect(screen.getByRole('alert')).toHaveTextContent('일치하지 않습니다')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('surfaces a malformed queue payload without replaying the intent', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('not json', { status: 502 })))

    render(<QueueClient />)
    await flushQueueRequest()

    expect(screen.getByRole('alert')).toHaveTextContent('확인할 수 없습니다')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('shows a safe return state after reload loses the memory-only intent', () => {
    clearQueuedIntent()
    vi.stubGlobal('fetch', vi.fn())

    render(<QueueClient returnHref="/shop" />)

    expect(screen.getByText('이어갈 요청이 없습니다')).toBeVisible()
    expect(screen.queryByRole('button', { name: '다시 대기하기' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '스토어로' })).toHaveAttribute('href', '/shop')
    expect(fetch).not.toHaveBeenCalled()
  })

  // queue-client.tsx 의 react-hooks/set-state-in-effect 억제는 "poll 이 첫 await 전에는
  // 상태를 건드리지 않는다" 는 전제 위에 서 있다. 그 전제를 여기서 고정한다.
  it('does not change the view before the first await inside poll', () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      queueResponse(202, { state: 'WAITING', rank: 5, retryAfterSeconds: 30 }),
    ))

    render(<QueueClient />)

    // 마운트 이펙트가 poll() 을 호출한 직후 — 아직 아무것도 flush 하지 않은 시점이다.
    expect(screen.getByText('순번을 확인하고 있습니다')).toBeVisible()
    expect(screen.queryByText('거의 다 왔습니다')).not.toBeInTheDocument()
  })

  it('clears its scheduled poll on unmount', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      queueResponse(202, { state: 'WAITING', rank: 5, retryAfterSeconds: 30 }),
    ))
    const screenView = render(<QueueClient />)
    await flushQueueRequest()
    expect(screen.getByText('거의 다 왔습니다')).toBeVisible()

    screenView.unmount()
    await act(() => vi.advanceTimersByTimeAsync(30_000))
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
