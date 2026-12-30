'use client'

import { queueApiResponseSchema, type QueueResponse } from '@omi/api'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'

import { resolveCheckoutUrl } from '../lib/checkout-url'
import { sessionFetch } from '../lib/session'
import { CloseIcon } from './icons'
import { claimQueuedIntent, getQueuedIntent, type QueueIntent, rememberQueueIntent } from './queue-intent-store'
import { Sentences } from './sentences'

type QueueView =
  | { kind: 'checking' }
  | { kind: 'waiting'; rank: number; retryAfterSeconds: number }
  | { kind: 'replaying' }
  | { kind: 'expired' }
  | { kind: 'missing-intent' }
  | { kind: 'result'; ok: boolean; message: string }
  | { kind: 'unconfirmed' }
  | { kind: 'error'; message: string }

const DIAL_CIRCUMFERENCE = 339.3
const NEAR_FRONT_RANK = 10

const waitSentences = ['동시 접속이 많아 순서대로 입장하고 있습니다.', '이 화면을 유지하면 자동으로 입장됩니다.'] as const
const nearSentences = ['곧 입장합니다.', '결제 정보를 미리 준비해두시면 더 빠르게 주문할 수 있습니다.'] as const
const waitHintSentences = ['창을 닫으면 순번이 사라집니다.', '새로고침해도 순번은 유지됩니다.'] as const
const expiredSentences = ['일정 시간 응답이 없어 순번이 해제되었습니다.', '다시 시도하면 새 순번을 받습니다.'] as const
const missingSentences = ['대기 중이던 요청이 남아 있지 않습니다.', '처음 화면에서 다시 시도해주세요.'] as const
const unconfirmedSentences = ['요청은 보냈지만 응답을 받지 못했습니다.', '다시 주문하기 전에 주문 내역을 확인해주세요.'] as const

function retrySeconds(response: Response, data: QueueResponse): number {
  if (data.state !== 'WAITING') return 0
  const fromHeader = Number(response.headers.get('Retry-After'))
  return Number.isInteger(fromHeader) && fromHeader > 0
    ? Math.max(fromHeader, data.retryAfterSeconds)
    : data.retryAfterSeconds
}

async function readQueueStatus(): Promise<{ response: Response; data: QueueResponse }> {
  const response = await sessionFetch('/api/queue/status', { headers: { Accept: 'application/json' } })
  const payload: unknown = await response.json().catch(() => null)
  const parsed = queueApiResponseSchema.safeParse(payload)
  if (!parsed.success) throw new Error('대기열 응답을 확인할 수 없습니다. 다시 시도해주세요.')

  const { data } = parsed.data
  const expectedStatus = data.state === 'WAITING' ? 202 : data.state === 'READY' ? 200 : 410
  if (response.status !== expectedStatus) throw new Error('대기열 응답 상태가 일치하지 않습니다.')
  return { response, data }
}

function messageFromDownstream(payload: unknown, fallback: string): string {
  if (typeof payload === 'object' && payload !== null && 'message' in payload) {
    const { message } = payload as { message?: unknown }
    if (typeof message === 'string' && message.trim()) return message
  }
  return fallback
}

type ReplayOutcome =
  | { kind: 'queued'; rank: number; retryAfterSeconds: number }
  | { kind: 'checkout'; url: string }
  | { kind: 'done'; ok: boolean; message: string }

function checkoutUrlFrom(payload: unknown): string | null {
  const data = (payload as { data?: { checkoutUrl?: unknown } | null } | null)?.data
  return typeof data?.checkoutUrl === 'string' && data.checkoutUrl ? data.checkoutUrl : null
}

async function replay(intent: QueueIntent): Promise<ReplayOutcome> {
  const headers = new Headers({ 'Idempotency-Key': intent.idempotencyKey })
  if (intent.body !== undefined) headers.set('Content-Type', intent.contentType ?? 'application/json')

  const response = await sessionFetch(intent.url, { method: intent.method, headers, body: intent.body })
  const payload: unknown = await response.json().catch(() => null)
  if (response.status === 202) {
    const queued = queueApiResponseSchema.safeParse(payload)
    if (!queued.success || queued.data.data.state !== 'WAITING') throw new Error('대기열 응답을 확인할 수 없습니다.')
    return { kind: 'queued', rank: queued.data.data.rank, retryAfterSeconds: retrySeconds(response, queued.data.data) }
  }
  const checkoutUrl = response.ok ? checkoutUrlFrom(payload) : null
  if (checkoutUrl) return { kind: 'checkout', url: resolveCheckoutUrl(checkoutUrl, window.location.origin) }
  return {
    kind: 'done',
    ok: response.ok,
    message: messageFromDownstream(payload, response.ok ? '요청이 완료되었습니다.' : '요청을 완료하지 못했습니다.'),
  }
}

function waitEstimate(rank: number): string {
  if (rank <= NEAR_FRONT_RANK) return '10초 이내'
  if (rank < 60) return `약 ${rank}초`
  return `약 ${Math.ceil(rank / 60)}분`
}

interface QueueClientProps {
  returnHref?: string
  /** 요청이 아니라 화면을 보려고 기다릴 때, 차례가 되면 열 주소. */
  nextHref?: string
}

export function QueueClient({ returnHref = '/shop', nextHref }: QueueClientProps) {
  const router = useRouter()
  const [view, setView] = useState<QueueView>(() => getQueuedIntent() || nextHref ? { kind: 'checking' } : { kind: 'missing-intent' })
  const [countdown, setCountdown] = useState(0)
  const [initialRank, setInitialRank] = useState<number | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelledRef = useRef(false)

  // setTimeout 재귀 호출이 선언 전 poll 을 잡지 않도록 ref 를 거친다.
  const pollRef = useRef<() => Promise<void>>(async () => {})

  const wait = useCallback((rank: number, seconds: number) => {
    setInitialRank((current) => current ?? rank)
    setView({ kind: 'waiting', rank, retryAfterSeconds: seconds })
    setCountdown(seconds)
    timerRef.current = setTimeout(() => { void pollRef.current() }, seconds * 1000)
  }, [])

  const submit = useCallback(async (intent: QueueIntent) => {
    setView({ kind: 'replaying' })
    try {
      const outcome = await replay(intent)
      if (outcome.kind === 'queued') {
        // 처리되지 않고 다시 대기열에 섰다. 화면을 떠났어도 요청은 남겨 둔다.
        rememberQueueIntent(intent)
        if (!cancelledRef.current) wait(outcome.rank, outcome.retryAfterSeconds)
        return
      }
      if (cancelledRef.current) return
      if (outcome.kind === 'checkout') window.location.assign(outcome.url)
      else setView({ kind: 'result', ok: outcome.ok, message: outcome.message })
    } catch {
      // 응답을 잃었을 뿐 주문은 만들어졌을 수 있다. 자동으로 다시 보내지 않는다.
      if (!cancelledRef.current) setView({ kind: 'unconfirmed' })
    }
  }, [wait])

  const poll = useCallback(async () => {
    try {
      const { response, data } = await readQueueStatus()
      if (cancelledRef.current) return

      if (data.state === 'WAITING') {
        wait(data.rank, retrySeconds(response, data))
        return
      }

      if (data.state === 'EXPIRED') {
        setView({ kind: 'expired' })
        return
      }

      const intent = claimQueuedIntent()
      if (intent) await submit(intent)
      else if (nextHref) router.replace(nextHref)
      else setView({ kind: 'missing-intent' })
    } catch (error) {
      if (!cancelledRef.current) {
        setView({ kind: 'error', message: error instanceof Error ? error.message : '대기열 상태를 확인하지 못했습니다.' })
      }
    }
  }, [nextHref, router, submit, wait])

  useEffect(() => {
    pollRef.current = poll
  }, [poll])

  useEffect(() => {
    if (!getQueuedIntent() && !nextHref) return
    cancelledRef.current = false
    // poll 은 첫 await 이전에 setState 를 하지 않아 규칙이 막으려는 동기 연쇄 렌더가 없다.
    // 타이머로 미루면 마운트 직후 첫 조회가 사라져 대기열 진입이 한 틱 늦어진다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void poll()
    return () => {
      cancelledRef.current = true
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [nextHref, poll])

  const waitingRank = view.kind === 'waiting' ? view.rank : 0

  useEffect(() => {
    if (view.kind !== 'waiting') return
    const ticker = setInterval(() => setCountdown((value) => (value > 0 ? value - 1 : 0)), 1000)
    return () => clearInterval(ticker)
  }, [view.kind, waitingRank])

  function retryQueue() {
    setInitialRank(null)
    // 상태 조회만으로는 새 순번이 생기지 않는다. 만료됐으면 원래 요청을 다시 보내 줄을 선다.
    if (view.kind === 'expired') {
      const intent = claimQueuedIntent()
      if (intent) { void submit(intent); return }
      if (nextHref) { router.replace(nextHref); return }
    }
    setView({ kind: 'checking' })
    void poll()
  }

  if (view.kind === 'waiting') {
    const startRank = initialRank ?? view.rank
    const progress = startRank > 0 ? Math.min(0.98, Math.max(0, (startRank - view.rank) / startRank)) : 0
    const nearFront = view.rank <= NEAR_FRONT_RANK

    return (
      <section aria-live="polite" className="queue-page">
        <p className="eyebrow">DROP 04 · 접속 대기</p>
        <div className="queue-dial" aria-label={`대기 순번 ${view.rank}번`}>
          <svg aria-hidden="true" viewBox="0 0 120 120">
            <circle className="track" cx="60" cy="60" r="54" />
            <circle className="bar" cx="60" cy="60" r="54" strokeDasharray={DIAL_CIRCUMFERENCE} strokeDashoffset={DIAL_CIRCUMFERENCE * (1 - progress)} />
          </svg>
          <b>{view.rank}<small>내 순번</small></b>
        </div>
        <h1>{nearFront ? '거의 다 왔습니다' : '접속을 기다리고 있습니다'}</h1>
        <p><Sentences sentences={nearFront ? nearSentences : waitSentences} /></p>
        <div className="queue-meta">
          <span className="queue-chip">앞에 <b>{view.rank - 1}</b>명</span>
          <span className="queue-chip">예상 <b>{waitEstimate(view.rank)}</b></span>
          <span aria-live="off" className="queue-chip"><b>{countdown}</b>초 후 재확인</span>
        </div>
        <div className="queue-bar" aria-hidden="true"><i style={{ width: `${progress * 100}%` }} /></div>
        {nearFront
          ? <p className="queue-hint">차례가 되면 자동으로 이어집니다.</p>
          : <p className="queue-hint"><Sentences sentences={waitHintSentences} /></p>}
      </section>
    )
  }

  if (view.kind === 'expired' || view.kind === 'missing-intent' || view.kind === 'error') {
    return (
      <section aria-live="polite" className="queue-page">
        <p className="eyebrow">DROP 04</p>
        <div className="result-mark is-fail" style={{ marginBottom: 20 }}><CloseIcon /></div>
        <h1>{view.kind === 'error' ? '대기열 상태를 확인하지 못했습니다' : view.kind === 'expired' ? '대기 순번이 만료되었습니다' : '이어갈 요청이 없습니다'}</h1>
        {view.kind === 'error'
          ? <p role="alert">{view.message}</p>
          : <p><Sentences sentences={view.kind === 'expired' ? expiredSentences : missingSentences} /></p>}
        <div className="result-actions">
          {view.kind === 'missing-intent' ? null : <button className="button dark" onClick={retryQueue} type="button">다시 대기하기</button>}
          <Link className="button ghost" href={returnHref}>스토어로</Link>
        </div>
      </section>
    )
  }

  if (view.kind === 'unconfirmed') {
    return (
      <section aria-live="polite" className="queue-page">
        <div className="result-mark is-fail" style={{ marginBottom: 20 }}><CloseIcon /></div>
        <h1>주문 결과를 확인하지 못했습니다</h1>
        <p><Sentences sentences={unconfirmedSentences} /></p>
        <div className="result-actions">
          <Link className="button dark" href="/account/orders">주문 내역 보기</Link>
          <Link className="button ghost" href={returnHref}>스토어로</Link>
        </div>
      </section>
    )
  }

  if (view.kind === 'result' && !view.ok) {
    return (
      <section aria-live="polite" className="queue-page">
        <p className="eyebrow">DROP 04</p>
        <div className="result-mark is-fail" style={{ marginBottom: 20 }}><CloseIcon /></div>
        <h1>요청을 처리하지 못했습니다</h1>
        <p role="alert">{view.message}</p>
        <div className="result-actions">
          <Link className="button dark" href="/cart">장바구니 보기</Link>
          <Link className="button ghost" href={returnHref}>다른 제품 보기</Link>
        </div>
      </section>
    )
  }

  if (view.kind === 'result') {
    return (
      <section aria-live="polite" className="queue-page">
        <p className="eyebrow">DROP 04</p>
        <h1>요청이 완료되었습니다</h1>
        <p>{view.message}</p>
        <div className="result-actions">
          <Link className="button dark" href="/account/orders">주문 내역 보기</Link>
          <Link className="button ghost" href={returnHref}>계속 쇼핑하기</Link>
        </div>
      </section>
    )
  }

  return (
    <section aria-live="polite" className="queue-page">
      <p className="eyebrow">DROP 04 · 접속 대기</p>
      <div className="app-spinner" style={{ margin: '0 auto 22px' }} />
      <h1>{view.kind === 'replaying' ? '주문을 처리하고 있습니다' : '순번을 확인하고 있습니다'}</h1>
      <p className="queue-hint">{view.kind === 'replaying' ? '이 화면을 닫지 말아주세요.' : '잠시만 기다려주세요.'}</p>
    </section>
  )
}
