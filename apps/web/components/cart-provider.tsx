'use client'

import { apiResponseSchema, cartBackendSchema, type Product } from '@omi/api'
import { cartReducer, createEmptyCart, getCartSummary, type CartItemView, type CartState } from '@omi/domain'
import { createContext, type ReactNode, useContext, useEffect, useReducer } from 'react'

interface CartContextValue {
  state: CartState
  itemCount: number
  subtotal: number
  add: (product: Product) => Promise<boolean>
  setQuantity: (productId: string, quantity: number) => Promise<boolean>
  remove: (productId: string) => Promise<boolean>
  restore: (item: CartItemView, index: number) => Promise<boolean>
  clear: () => Promise<void>
}

const CartContext = createContext<CartContextValue | undefined>(undefined)

// 게이트웨이는 부하가 걸리면 저장 없이 202(대기열)를 돌려준다. 401은 비로그인이라 세션 안 장바구니만 쓴다.
async function send(url: string, init: RequestInit): Promise<boolean> {
  try {
    const response = await fetch(url, init)
    return response.status === 401 || (response.ok && response.status !== 202)
  } catch {
    return false
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, undefined, createEmptyCart)
  const summary = getCartSummary(state)

  useEffect(() => {
    fetch('/api/carts')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: unknown) => {
        const parsed = apiResponseSchema(cartBackendSchema).safeParse(json)
        if (!parsed.success) return
        const items: CartItemView[] = parsed.data.data.map((row) => ({
          productId: row.productId,
          name: row.name,
          thumbnailImgUrl: row.thumbnailImgUrl ?? '',
          originalPrice: row.originalPrice,
          discountedPrice: row.discountedPrice,
          discountPercent: row.discountPercent,
          quantity: row.quantity,
        }))
        dispatch({ type: 'replace', items })
      })
      .catch(() => {})
  }, [])

  // 낙관적 변경이 거절되면 해당 상품만 이전 수량과 위치로 되돌린다.
  async function sendOrRestore(productId: string, url: string, init: RequestInit): Promise<boolean> {
    const index = state.items.findIndex((item) => item.productId === productId)
    const item = state.items[index]
    const applied = await send(url, init)
    if (!applied && item) dispatch({ type: 'restore', item, index })
    return applied
  }

  const value: CartContextValue = {
    state,
    ...summary,
    add: async (product) => {
      const applied = await send('/api/carts/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.productId, quantity: 1 }),
      })
      if (applied) dispatch({ type: 'add', product })
      return applied
    },
    setQuantity: (productId, quantity) => {
      dispatch({ type: 'setQuantity', productId, quantity })
      return quantity <= 0
        ? sendOrRestore(productId, `/api/carts/products/${encodeURIComponent(productId)}`, { method: 'DELETE' })
        : sendOrRestore(productId, '/api/carts/products', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId, quantity }),
        })
    },
    remove: (productId) => {
      dispatch({ type: 'remove', productId })
      return sendOrRestore(productId, `/api/carts/products/${encodeURIComponent(productId)}`, { method: 'DELETE' })
    },
    // POST 는 수량을 누적한다. 삭제된 상품에 이전 수량을 그대로 보내면 원래대로 돌아온다.
    restore: async (item, index) => {
      const applied = await send('/api/carts/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: item.productId, quantity: item.quantity }),
      })
      if (applied) dispatch({ type: 'restore', item, index })
      return applied
    },
    clear: async () => {
      dispatch({ type: 'clear' })
      await fetch('/api/carts/clear', { method: 'DELETE' }).catch(() => {})
    },
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used inside CartProvider')
  return context
}
