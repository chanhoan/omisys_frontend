import Link from 'next/link'
import { type ReactNode } from 'react'

import { StateBlock } from '../state-block'

interface AdminListProps {
  label: string
  columns: readonly string[]
  /** null 은 조회 실패다. 빈 목록과 구분해서 보여준다. */
  page: { content: readonly unknown[]; number: number; totalPages: number } | null
  path: string
  params?: Record<string, string | undefined>
  empty: string
  children: ReactNode
}

export function AdminList({ label, columns, page, path, params = {}, empty, children }: AdminListProps) {
  if (!page) return <StateBlock description="잠시 후 새로고침해주세요." title="목록을 불러오지 못했습니다" />

  const href = (next: number) => {
    const search = new URLSearchParams({ page: String(next) })
    for (const [key, value] of Object.entries(params)) if (value) search.set(key, value)
    return `${path}?${search.toString()}`
  }

  return (
    <>
      {page.content.length === 0 ? <StateBlock title={empty} /> : (
        <div aria-label={label} className="admin-table" role="region" tabIndex={0}>
          <table>
            <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
            <tbody>{children}</tbody>
          </table>
        </div>
      )}
      {page.totalPages > 1 ? (
        <nav aria-label="페이지" className="pagination">
          {page.number > 0 ? <Link aria-label="이전 페이지" href={href(page.number - 1)}>‹</Link> : <a aria-disabled="true">‹</a>}
          <span className="admin-page-count">{page.number + 1} / {page.totalPages}</span>
          {page.number < page.totalPages - 1 ? <Link aria-label="다음 페이지" href={href(page.number + 1)}>›</Link> : <a aria-disabled="true">›</a>}
        </nav>
      ) : null}
    </>
  )
}
