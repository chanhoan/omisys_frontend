'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const MENU = [
  ['주문', '/admin/orders'],
  ['배송', '/admin/deliveries'],
  ['상품', '/admin/products'],
  ['이벤트', '/admin/events'],
  ['쿠폰', '/admin/coupons'],
  ['사전예약', '/admin/preorders'],
] as const

export function AdminNav() {
  const pathname = usePathname()
  return (
    <nav aria-label="관리자 메뉴" className="admin-nav">
      {MENU.map(([label, href]) => (
        <Link aria-current={pathname.startsWith(href) ? 'page' : undefined} href={href} key={href}>{label}</Link>
      ))}
    </nav>
  )
}
