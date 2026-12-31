import type { Metadata } from 'next'

import { Sentences } from '../../components/sentences'
import { SignupForm } from '../../components/signup-form'

export const metadata: Metadata = { title: '회원가입' }

const sentences = ['가입하면 이벤트 쿠폰을 받고 주문할 수 있습니다.'] as const

interface SignupPageProps { searchParams: Promise<{ next?: string }> }

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const { next } = await searchParams

  return (
    <section className="auth-page section">
      <div>
        <p className="eyebrow">SIGN UP</p>
        <h1>OMI를<br />시작하세요.</h1>
        <p><Sentences sentences={sentences} /></p>
      </div>
      <SignupForm nextPath={next} />
    </section>
  )
}
