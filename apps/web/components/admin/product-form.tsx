'use client'

import type { Category, Product } from '@omi/api'
import { useRouter } from 'next/navigation'
import { type FormEvent } from 'react'

import { FormErrorBox } from '../form-error-box'
import { leafCategories } from './category-select'
import { useAdminMutation } from './use-admin-mutation'

// product-service 에 업로드 한도 설정이 없어 Spring 기본값(파일당 1MB)이 적용된다.
const MAX_IMAGE_BYTES = 1024 * 1024
const IMAGES = [['productImg', '대표 이미지'], ['detailImg', '상세 이미지']] as const

interface ProductFormProps { categories: readonly Category[]; product?: Product }

export function ProductForm({ categories, product }: ProductFormProps) {
  const router = useRouter()
  const { run, pending, error, setError } = useAdminMutation()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const text = (name: string) => String(data.get(name) ?? '').trim()
    const required = [['productName', '상품 이름'], ['brandName', '브랜드'], ['mainColor', '색상'], ['size', '사이즈'], ['description', '설명']] as const
    const missing = required.find(([name]) => !text(name))
    if (missing) { setError(`${missing[1]}을(를) 입력하세요.`); return }

    const body = new FormData()
    body.set('request', new Blob([JSON.stringify({
      ...(product ? { productId: product.productId, isPublic: data.has('isPublic') } : {}),
      categoryId: Number(text('categoryId')),
      productName: text('productName'),
      brandName: text('brandName'),
      mainColor: text('mainColor'),
      size: text('size'),
      originalPrice: Number(text('originalPrice')),
      // 비워 보내면 서버가 null 로 저장하고, 상품 응답이 계약(숫자)과 어긋난다.
      discountPercent: Number(text('discountPercent')),
      stock: Number(text('stock')),
      description: text('description'),
      limitCountPerUser: Number(text('limitCountPerUser')),
      tags: text('tags').split(',').map((tag) => tag.trim()).filter(Boolean),
    })], { type: 'application/json' }))

    for (const [name, label] of IMAGES) {
      const file = (form.elements.namedItem(name) as HTMLInputElement).files?.[0]
      if (file) {
        if (file.size > MAX_IMAGE_BYTES) { setError(`${label}는 1MB 이하만 올릴 수 있습니다.`); return }
        body.set(name, file)
      } else if (product) {
        // 두 파트는 수정 때도 필수다. 빈 파일을 보내면 서버가 기존 이미지를 유지한다.
        body.set(name, new File([], 'unchanged.png'))
      } else { setError(`${label}를 선택하세요.`); return }
    }

    const saved = await run('/api/products', { method: product ? 'PATCH' : 'POST', body }, product ? '상품을 수정했습니다.' : '상품을 등록했습니다.')
    if (saved) router.push(`/admin/products?categoryId=${text('categoryId')}`)
  }

  return (
    <form className="admin-form" onSubmit={handleSubmit}>
      {error ? <FormErrorBox>{error}</FormErrorBox> : null}
      <label>카테고리
        <select defaultValue={product?.categoryId} name="categoryId" required>
          {leafCategories(categories).map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
      </label>
      <label>상품 이름<input defaultValue={product?.productName} name="productName" required type="text" /></label>
      <label>브랜드<input defaultValue={product?.brandName} name="brandName" required type="text" /></label>
      <label>색상<input defaultValue={product?.mainColor} name="mainColor" required type="text" /></label>
      <label>사이즈<input defaultValue={product?.size} name="size" required type="text" /></label>
      <label>정가(원)<input defaultValue={product?.originalPrice} min={1000} name="originalPrice" required step={1} type="number" /></label>
      <label>할인율(%)<input defaultValue={product?.discountPercent ?? 0} max={100} min={0} name="discountPercent" required step="any" type="number" /></label>
      <label>재고<input defaultValue={product?.stock} min={0} name="stock" required step={1} type="number" /></label>
      <label>1인당 구매 한도<input defaultValue={product?.limitCountPerUser ?? 0} min={0} name="limitCountPerUser" required step={1} type="number" /><span className="field-hint">0이면 제한이 없습니다.</span></label>
      <label>태그<input defaultValue={product?.tags.join(', ')} name="tags" placeholder="COUPON, NEW" type="text" /><span className="field-hint">쉼표로 구분합니다. COUPON 태그가 있어야 쿠폰을 쓸 수 있습니다.</span></label>
      <label className="is-wide">설명<textarea defaultValue={product?.description} name="description" required rows={5} /></label>
      {IMAGES.map(([name, label]) => (
        <label key={name}>{label}
          <input accept="image/png,image/jpeg,image/webp" name={name} required={!product} type="file" />
          <span className="field-hint">{product ? '선택하지 않으면 지금 이미지를 유지합니다. ' : ''}1MB 이하 PNG, JPG, WebP</span>
        </label>
      ))}
      {product ? <label className="is-check"><input defaultChecked={product.public} name="isPublic" type="checkbox" />스토어에 공개</label> : null}
      <div className="form-actions is-wide">
        <button className="button dark" disabled={pending} type="submit">{pending ? '저장 중…' : '저장'}</button>
      </div>
    </form>
  )
}
