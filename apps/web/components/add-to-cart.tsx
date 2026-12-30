'use client'

import type { Product } from '@omi/api'
import { formatWon, getPurchaseLimit } from '@omi/domain'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

import { useCart } from './cart-provider'
import { ConfirmDialog } from './confirm-dialog'
import { FormErrorBox } from './form-error-box'

export function AddToCart({ product }: { product: Product }) {
  const { state, add } = useCart()
  const router = useRouter()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [added, setAdded] = useState(false)
  const isSoldOut = product.soldout || product.stock === 0
  const limit = getPurchaseLimit(product.limitCountPerUser)
  const atLimit = limit != null && (state.items.find((item) => item.productId === product.productId)?.quantity ?? 0) >= limit

  async function handleAdd() {
    setPending(true)
    setFailed(false)
    if (await add(product)) setAdded(true)
    else setFailed(true)
    setPending(false)
  }

  function closeSheet() {
    setAdded(false)
    // 담는 동안 버튼이 비활성화되어 다이얼로그가 기억한 포커스 위치가 남지 않는다.
    buttonRef.current?.focus()
  }

  return (
    <div className="buy-bar">
      <strong className="buy-bar-price">{formatWon(product.discountedPrice)}</strong>
      <div className="buy-bar-action">
        <button
          className="button dark full"
          disabled={isSoldOut || atLimit || pending}
          onClick={handleAdd}
          ref={buttonRef}
          type="button"
        >
          {isSoldOut ? '품절' : pending ? '장바구니에 담는 중' : atLimit ? '구매 한도에 도달했습니다' : '장바구니에 담기'}
        </button>
        {failed ? <FormErrorBox style={{ marginTop: 12 }}>담지 못했습니다. 잠시 후 다시 담아주세요.</FormErrorBox> : null}
      </div>
      <ConfirmDialog
        cancelLabel="계속 쇼핑하기"
        confirmLabel="장바구니 보기"
        description={<><span className="s">{product.productName}</span><span className="s">{formatWon(product.discountedPrice)}</span></>}
        onCancel={closeSheet}
        onConfirm={() => { setAdded(false); router.push('/cart') }}
        open={added}
        title="장바구니에 담았습니다"
      />
    </div>
  )
}
