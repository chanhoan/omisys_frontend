import { useEffect, useEffectEvent } from 'react'

/** 결제 페이지에서 뒤로 가면 bfcache 가 이전 React 상태 그대로 화면을 되살린다. 그때 `callback` 을 부른다. */
export function usePageRestore(callback: () => void) {
  const onRestore = useEffectEvent(callback)

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => { if (event.persisted) onRestore() }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])
}
