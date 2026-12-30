import type { Metadata } from 'next'
import Link from 'next/link'

import { AdminNav } from '../../components/admin/admin-nav'
import { GateCard } from '../../components/gate-card'
import { LockIcon } from '../../components/icons'
import { isAdminRole } from '../../lib/admin-fetch'
import { admitted, getCurrentUser } from '../../lib/server-fetch'
import './admin.css'

export const metadata: Metadata = { title: '관리자', robots: { index: false } }

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await admitted('/admin', getCurrentUser())

  if (!user || !isAdminRole(user.role)) {
    return (
      <section className="admin-page section">
        <GateCard
          action={user
            ? <Link className="button dark" href="/">홈으로</Link>
            : <Link className="button dark" href="/login?next=/admin">로그인</Link>}
          description={user ? '관리자 또는 매니저 계정으로 로그인해주세요.' : undefined}
          icon={<LockIcon />}
          title={user ? '관리자만 볼 수 있습니다' : '로그인이 필요합니다'}
        />
      </section>
    )
  }

  return <section className="admin-page section"><AdminNav />{children}</section>
}
