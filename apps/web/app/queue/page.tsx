import { safeNextPath } from '@omi/api'
import type { Metadata } from 'next'

import { QueueClient } from '../../components/queue-client'

export const metadata: Metadata = { title: '접속 대기' }

interface QueuePageProps { searchParams: Promise<{ next?: string }> }

export default async function QueuePage({ searchParams }: QueuePageProps) {
  const { next } = await searchParams
  return <QueueClient nextHref={next ? safeNextPath(next, '/') : undefined} />
}
