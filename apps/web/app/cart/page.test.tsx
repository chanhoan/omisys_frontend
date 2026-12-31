import '@testing-library/jest-dom/vitest'

import { catalogProducts, toCartItem } from '@omi/domain'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ToastProvider } from '../../components/toast'
import CartPage from './page'

const items = [
  { ...toCartItem(catalogProducts[0], 2), thumbnailImgUrl: '' },
  { ...toCartItem(catalogProducts[1], 1), thumbnailImgUrl: '' },
]
const cart = { subtotal: 1000 }
const remove = vi.fn()
const restore = vi.fn()
const setQuantity = vi.fn()

vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }))
vi.mock('../../components/cart-provider', () => ({ useCart: () => ({ state: { items }, subtotal: cart.subtotal, setQuantity, remove, restore }) }))

const renderPage = () => render(<ToastProvider><CartPage /></ToastProvider>)
const deleteSecond = () => fireEvent.click(screen.getAllByRole('button', { name: '삭제' })[1])

describe('CartPage', () => {
  beforeEach(() => {
    remove.mockResolvedValue(true)
    restore.mockResolvedValue(true)
  })
  afterEach(() => { cleanup(); vi.resetAllMocks() })

  it.each([
    [19_999, '₩3,000', '₩22,999'],
    [20_000, '무료', '₩20,000'],
  ])('adds the shipping fee to the amount due for a %i won cart', (subtotal, fee, due) => {
    cart.subtotal = subtotal
    renderPage()

    expect(screen.getByText('배송비').parentElement).toHaveTextContent(`배송비${fee}`)
    const totals = screen.getAllByText('결제 예정')
    expect(totals).toHaveLength(2)
    for (const label of totals) expect(label.parentElement).toHaveTextContent(`결제 예정${due}`)
    expect(screen.getByText(/이상 무료배송/)).toHaveTextContent('₩20,000 이상 무료배송, 미만은 ₩3,000.')
  })

  it('disables the decrement button at quantity 1', () => {
    renderPage()
    const [atTwo, atOne] = screen.getAllByRole('button', { name: '수량 줄이기' })

    expect(atTwo).toBeEnabled()
    expect(atOne).toBeDisabled()
  })

  it('offers undo after a successful delete', async () => {
    renderPage()
    deleteSecond()
    fireEvent.click(await screen.findByRole('button', { name: '실행 취소' }))

    expect(remove).toHaveBeenCalledWith(items[1].productId)
    expect(restore).toHaveBeenCalledWith(items[1], 1)
  })

  it('reports a failed undo', async () => {
    restore.mockResolvedValue(false)
    renderPage()
    deleteSecond()
    fireEvent.click(await screen.findByRole('button', { name: '실행 취소' }))

    expect(await screen.findByText('되돌리지 못했습니다. 다시 담아주세요.')).toBeVisible()
  })

  it('does not offer undo when the delete fails', async () => {
    remove.mockResolvedValue(false)
    renderPage()
    deleteSecond()

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('삭제하지 못했습니다'))
    expect(screen.queryByRole('button', { name: '실행 취소' })).toBeNull()
  })
})
