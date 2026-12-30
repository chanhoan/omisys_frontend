import { type NextRequest, NextResponse } from 'next/server'

const PROTECTED_PREFIXES = ['/account', '/checkout', '/admin']
// 결제사에서 돌아오는 요청에는 SameSite=Strict 쿠키가 실리지 않는다. 여기서 막으면 주문 정보를 잃는다.
const PAYMENT_RETURN_PATH = '/checkout/result'

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const isProtected = pathname !== PAYMENT_RETURN_PATH && PROTECTED_PREFIXES.some((p) => pathname.startsWith(p))
  if (!isProtected || request.cookies.has('accessToken')) return NextResponse.next()

  const loginUrl = new URL('/login', request.url)
  loginUrl.searchParams.set('next', pathname + search)
  return NextResponse.redirect(loginUrl)
}

export const config = {
  matcher: ['/account/:path*', '/checkout/:path*', '/admin/:path*'],
}
