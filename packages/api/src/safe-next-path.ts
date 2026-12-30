export function safeNextPath(value: string | null | undefined, fallback = '/account'): string {
  // 브라우저는 `/\` 도 `//` 처럼 외부 호스트로 읽는다.
  if (!value || !/^\/(?![/\\])/.test(value)) return fallback
  return value
}
