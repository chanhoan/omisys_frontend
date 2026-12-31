import type { Metadata } from 'next'

import { Banner } from '../../components/banner'
import { LoginForm } from '../../components/login-form'
import { Sentences } from '../../components/sentences'

export const metadata: Metadata = { title: '로그인' }

interface LoginPageProps { searchParams: Promise<{ next?: string; joined?: string }> }

const sentences = ['주문과 혜택을 한곳에서.', 'GOLD부터는 신규 드롭 선공개.'] as const

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next, joined } = await searchParams
  const joinedSentences = ['가입이 끝났습니다.', next ? '로그인하면 보던 화면으로 돌아갑니다.' : '로그인해 주세요.']

  return (
    <section className="auth-page section">
      <div>
        <p className="eyebrow">SIGN IN</p>
        <h1>다시 만나<br />반갑습니다.</h1>
        <p><Sentences sentences={sentences} /></p>
        {joined === '1' ? <Banner><Sentences sentences={joinedSentences} /></Banner> : null}
      </div>
      <LoginForm nextPath={next} />
    </section>
  )
}
