// 인증 쿠키는 HttpOnly 라 읽을 수 없다. 로그인한 적이 있는지와 마지막 발급 시각만 따로 적어 두고,
// 비로그인 401 과 만료된 401 을 구분하는 데 쓴다. 토큰 자체는 저장하지 않는다.
const SESSION_KEY = 'omi.session.v1'
const REFRESH_LOCK = 'omi.session.refresh'
export const SESSION_EXPIRED_EVENT = 'omi:session-expired'

type RefreshOutcome = 'renewed' | 'expired' | 'failed'

export class SessionExpiredError extends Error {
  constructor() {
    super('로그인이 만료되었습니다. 다시 로그인해주세요.')
    this.name = 'SessionExpiredError'
  }
}

export function sessionIssuedAt(): number | null {
  try {
    const value = Number(window.localStorage.getItem(SESSION_KEY))
    return value > 0 ? value : null
  } catch {
    return null
  }
}

export function markSession(): void {
  try {
    // 같은 밀리초에 다시 발급돼도 값이 달라야 다른 요청이 갱신을 알아챈다.
    window.localStorage.setItem(SESSION_KEY, String(Math.max(Date.now(), (sessionIssuedAt() ?? 0) + 1)))
  } catch { /* 저장소가 막힌 브라우저에서는 자동 갱신 없이 동작한다. */ }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY)
  } catch { /* markSession 과 같은 이유로 무시한다. */ }
}

let inFlight: Promise<RefreshOutcome> | null = null

async function requestRefresh(seenIssuedAt: number | null): Promise<RefreshOutcome> {
  const current = sessionIssuedAt()
  if (current === null) return 'expired'
  if (current !== seenIssuedAt) return 'renewed'
  try {
    const response = await fetch('/api/auth/refresh', { method: 'POST', headers: { Accept: 'application/json' } })
    if (response.ok) {
      markSession()
      return 'renewed'
    }
    if (response.status >= 500) return 'failed'
    clearSession()
    return 'expired'
  } catch {
    return 'failed'
  }
}

/**
 * refresh 토큰은 한 번 쓰면 바뀐다. 동시에 두 번 보내면 하나가 실패하므로 탭 안에서는 한 요청으로 합치고,
 * 탭 사이에서는 잠금을 얻은 뒤 다른 탭이 이미 갱신했는지 확인한다.
 */
export function refreshSession(seenIssuedAt = sessionIssuedAt()): Promise<RefreshOutcome> {
  if (!inFlight) {
    const run = async (): Promise<RefreshOutcome> => navigator.locks
      ? await navigator.locks.request(REFRESH_LOCK, () => requestRefresh(seenIssuedAt))
      : requestRefresh(seenIssuedAt)
    inFlight = run().finally(() => { inFlight = null })
  }
  return inFlight
}

/** 만료된 401 이면 토큰을 한 번 갱신하고 다시 보낸다. 비로그인 401 은 그대로 돌려준다. */
export async function sessionFetch(url: string, init?: RequestInit): Promise<Response> {
  const issuedAt = sessionIssuedAt()
  const response = await fetch(url, init)
  if (response.status !== 401 || issuedAt === null) return response

  const outcome = await refreshSession(issuedAt)
  if (outcome === 'renewed') return fetch(url, init)
  if (outcome === 'failed') throw new Error('로그인 상태를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.')
  // 조회 실패로 보던 화면을 빼앗지 않는다. 사용자가 무언가를 하려던 때만 로그인으로 보낸다.
  if (init?.method && init.method !== 'GET') window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  throw new SessionExpiredError()
}

/** 게이트웨이의 202 는 처리되지 않고 대기열에 들어갔다는 뜻이다. 성공으로 읽지 않도록 여기서 막는다. */
export async function sessionMutate(url: string, init: RequestInit): Promise<Response> {
  const response = await sessionFetch(url, init)
  if (response.status === 202) throw new Error('접속자가 많아 처리하지 못했습니다. 잠시 후 다시 시도해주세요.')
  return response
}
