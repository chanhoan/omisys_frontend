import '@testing-library/jest-dom/vitest'

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { catalogProducts } from '@omi/domain'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AddToCart } from './add-to-cart'
import { CartProvider } from './cart-provider'

const push = vi.fn()
vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ push }) }))

const SUCCESS = '장바구니에 담았습니다'
const FAILURE = '담지 못했습니다. 잠시 후 다시 담아주세요.'
const reply = (status: number) => new Response(JSON.stringify({ data: null }), { status })
const product = catalogProducts[0]

function renderButton(mutate: () => Promise<Response>, props = product) {
  vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => (init ? mutate() : Promise.resolve(reply(401)))))
  render(<CartProvider><AddToCart product={props} /></CartProvider>)
  return screen.getByRole('button', { name: /장바구니에 담기|품절/ })
}

describe('AddToCart', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); push.mockClear() })

  it.each([201, 401])('opens the sheet with name and price on %i', async (status) => {
    fireEvent.click(renderButton(() => Promise.resolve(reply(status))))

    const dialog = await screen.findByRole('dialog', { name: SUCCESS })
    expect(dialog).toHaveTextContent(product.productName)
    expect(dialog).toHaveTextContent(product.discountedPrice.toLocaleString('ko-KR'))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('goes to the cart from the sheet', async () => {
    fireEvent.click(renderButton(() => Promise.resolve(reply(201))))
    fireEvent.click(await screen.findByRole('button', { name: '장바구니 보기' }))

    expect(push).toHaveBeenCalledWith('/cart')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('returns focus to the add button when shopping continues', async () => {
    const button = renderButton(() => Promise.resolve(reply(201)))
    fireEvent.click(button)
    fireEvent.click(await screen.findByRole('button', { name: '계속 쇼핑하기' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(button).toHaveFocus()
    expect(push).not.toHaveBeenCalled()
  })

  it('disables the button once the cart holds the per-user limit', async () => {
    const button = renderButton(() => Promise.resolve(reply(201)), { ...product, limitCountPerUser: 1 })
    fireEvent.click(button)
    await screen.findByRole('dialog')

    expect(button).toHaveTextContent('구매 한도에 도달했습니다')
    expect(button).toBeDisabled()
  })

  it.each([{ soldout: true }, { stock: 0 }])('keeps the sold-out label for %o', (soldOut) => {
    const button = renderButton(() => Promise.resolve(reply(201)), { ...product, ...soldOut })

    expect(button).toHaveTextContent('품절')
    expect(button).toBeDisabled()
  })

  it.each<[string, () => Promise<Response>]>([
    ['202 waiting', () => Promise.resolve(reply(202))],
    ['500', () => Promise.resolve(reply(500))],
    ['thrown fetch', () => Promise.reject(new Error('offline'))],
  ])('shows an inline error on %s', async (_name, mutate) => {
    const button = renderButton(mutate)
    fireEvent.click(button)

    expect(await screen.findByRole('alert')).toHaveTextContent(FAILURE)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(button).toBeEnabled()
  })

  it('clears the error on retry', async () => {
    const button = renderButton(vi.fn<() => Promise<Response>>()
      .mockResolvedValueOnce(reply(500))
      .mockResolvedValueOnce(reply(201)))
    fireEvent.click(button)
    await screen.findByRole('alert')
    fireEvent.click(button)

    expect(screen.queryByRole('alert')).toBeNull()
    expect(await screen.findByRole('dialog')).toBeVisible()
  })
})
