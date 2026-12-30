// @vitest-environment node
import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'

import { middleware } from './middleware'

const visit = (path: string, cookie?: string) => middleware(new NextRequest(`https://shop.test${path}`, cookie ? { headers: { cookie } } : undefined))

describe('middleware', () => {
  it('lets the payment return through without cookies, keeping its parameters', () => {
    expect(visit('/checkout/result?status=success&orderId=12').headers.get('location')).toBeNull()
  })

  it('sends a signed-out visitor to login and back to the full address', () => {
    const location = new URL(visit('/account/orders?page=2').headers.get('location') ?? '')
    expect(location.pathname).toBe('/login')
    expect(location.searchParams.get('next')).toBe('/account/orders?page=2')
    expect(visit('/checkout').headers.get('location')).toContain('/login')
  })

  it('checks the access token cookie rather than any cookie', () => {
    expect(visit('/account', 'theme=dark').headers.get('location')).toContain('/login')
    expect(visit('/account', 'accessToken=a').headers.get('location')).toBeNull()
  })
})
