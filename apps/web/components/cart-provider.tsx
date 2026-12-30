'use client'

import { apiResponseSchema, cartBackendSchema, type Product } from '@omi/api'
import { cartReducer, createEmptyCart, getCartSummary, type CartItemView, type CartState } from '@omi/domain'
import { usePathname } from 'next/navigation'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useReducer, useRef } from 'react'

import { SessionExpiredError, sessionFetch, sessionIssuedAt } from '../lib/session'

interface CartContextValue {
  state: CartState
  itemCount: number
  subtotal: number
  add: (product: Product) => Promise<boolean>
  setQuantity: (productId: string, quantity: number) => Promise<boolean>
  remove: (productId: string) => Promise<boolean>
  restore: (item: CartItemView, index: number) => Promise<boolean>
  clear: () => Promise<void>
  /** 로그인·로그아웃 직후 호출한다. 비로그인 때 담은 상품을 계정으로 옮기고, 못 옮긴 것이 있으면 false. */
  syncSession: () => Promise<boolean>
}

const CartContext = createContext<CartContextValue | undefined>(undefined)

/** `unknown` 은 대기열이나 장애로 읽지 못한 상태다. 비로그인과 섞으면 저장 실패를 성공으로 알리게 된다. */
async function readServerCart(): Promise<readonly CartItemView[] | 'guest' | 'unknown'> {
  try {
    const response = await sessionFetch('/api/carts')
    if (response.status === 401) return 'guest'
    // 한 번도 담지 않았거나 주문으로 비워진 장바구니에 서버는 400 을 준다.
    if (response.status === 400) return []
    if (response.status !== 200) return 'unknown'
    const parsed = apiResponseSchema(cartBackendSchema).safeParse(await response.json())
    if (!parsed.success) return 'unknown'
    return parsed.data.data.map((row) => ({
      productId: row.productId,
      name: row.name,
      thumbnailImgUrl: row.thumbnailImgUrl ?? '',
      originalPrice: row.originalPrice,
      discountedPrice: row.discountedPrice,
      discountPercent: row.discountPercent,
      quantity: row.quantity,
    }))
  } catch (error) {
    return error instanceof SessionExpiredError ? 'guest' : 'unknown'
  }
}

function postItem(productId: string, quantity: number): [string, RequestInit] {
  return ['/api/carts/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId, quantity }),
  }]
}

/** `hasToken` 은 서버가 본 인증 쿠키다. 저장소가 막혀 로그인 표시를 남기지 못한 브라우저도 장바구니를 읽게 한다. */
export function CartProvider({ children, hasToken = false }: { children: ReactNode; hasToken?: boolean }) {
  const [state, dispatch] = useReducer(cartReducer, undefined, createEmptyCart)
  const summary = getCartSummary(state)

  const pathname = usePathname()
  // undefined 는 아직 서버 장바구니를 확인하지 못했다는 뜻이다.
  const isGuestRef = useRef<boolean | undefined>(undefined)

  /** 서버 장바구니를 읽고 비로그인 여부를 돌려준다. */
  const hydrate = useCallback(async (): Promise<boolean | undefined> => {
    // 비로그인이 분명하면 묻지 않는다. 화면마다 401 이 남는다.
    const cart = hasToken || sessionIssuedAt() !== null ? await readServerCart() : 'guest'
    if (cart === 'unknown') return isGuestRef.current
    if (cart === 'guest') {
      if (isGuestRef.current === false) dispatch({ type: 'clear' })
      isGuestRef.current = true
      return true
    }
    isGuestRef.current = false
    dispatch({ type: 'replace', items: cart })
    return false
  }, [hasToken])

  // 대기열 때문에 읽지 못했으면 다음 화면으로 옮길 때 다시 읽는다.
  useEffect(() => {
    if (isGuestRef.current === undefined) void hydrate()
  }, [hydrate, pathname])

  // 게이트웨이는 부하가 걸리면 저장 없이 202(대기열)를 돌려준다. 401 은 비로그인일 때만 세션 안 장바구니로 받아준다.
  async function send(url: string, init: RequestInit): Promise<boolean> {
    try {
      const response = await sessionFetch(url, init)
      if (response.status === 401) {
        if (isGuestRef.current === undefined) return await hydrate() === true
        // 로그인 상태에서 세션이 끝났다. 되돌리기가 먼저 반영되도록 기다리지 않고 장바구니를 비운다.
        if (!isGuestRef.current) void hydrate()
        return isGuestRef.current
      }
      return response.ok && response.status !== 202
    } catch (error) {
      if (error instanceof SessionExpiredError) void hydrate()
      return false
    }
  }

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
      const applied = await send(...postItem(product.productId, 1))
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
      const applied = await send(...postItem(item.productId, item.quantity))
      if (applied) dispatch({ type: 'restore', item, index })
      return applied
    },
    clear: async () => {
      dispatch({ type: 'clear' })
      await send('/api/carts/clear', { method: 'DELETE' })
    },
    syncSession: async () => {
      const guestItems = isGuestRef.current === true ? state.items : []
      if (guestItems.length > 0) isGuestRef.current = undefined
      // 같은 장바구니를 고치는 요청이라 순서대로 보낸다.
      let allMoved = true
      for (const item of guestItems) {
        if (!await send(...postItem(item.productId, item.quantity))) allMoved = false
      }
      await hydrate()
      return allMoved
    },
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used inside CartProvider')
  return context
}
