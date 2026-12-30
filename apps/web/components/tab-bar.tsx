'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { CalendarIcon, GridIcon, HomeIcon, SearchIcon, UserIcon } from './icons'

const tabs = [
  ['홈', '/', HomeIcon],
  ['스토어', '/shop', GridIcon],
  ['프리오더', '/preorder', CalendarIcon],
  ['검색', '/search', SearchIcon],
  ['내 정보', '/account', UserIcon],
] as const

// 자체 하단 버튼이 있거나 한 가지 일에 집중하는 화면에서는 탭 바를 숨긴다.
const HIDDEN_PREFIXES = ['/products/', '/checkout', '/queue', '/login', '/signup']

export function TabBar() {
  const pathname = usePathname()
  if (HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null

  return (
    <nav aria-label="주요 메뉴" className="tab-bar">
      {tabs.map(([label, href, TabIcon]) => (
        <Link aria-current={(href === '/' ? pathname === href : pathname.startsWith(href)) ? 'page' : undefined} href={href} key={href}>
          <TabIcon />{label}
        </Link>
      ))}
    </nav>
  )
}
