import { formatWon } from '@omi/domain'
import Link from 'next/link'

import { AdminAction } from '../../../components/admin/admin-action'
import { AdminList } from '../../../components/admin/admin-list'
import { CategorySelect } from '../../../components/admin/category-select'
import { getAdminProducts, pageNumber } from '../../../lib/admin-fetch'
import { admitted, getCategories } from '../../../lib/server-fetch'

interface Props { searchParams: Promise<{ categoryId?: string; page?: string }> }

export default async function AdminProductsPage({ searchParams }: Props) {
  const { categoryId, page } = await searchParams
  const categories = await admitted('/admin/products', getCategories()) ?? []
  const first = categories[0]
  const selected = categoryId ?? String(first?.subCategories?.[0]?.categoryId ?? first?.categoryId ?? '')
  const products = selected ? await admitted('/admin/products', getAdminProducts(pageNumber(page), selected)) : null

  return (
    <>
      <div className="admin-head">
        <h1>상품</h1>
        <Link className="button dark small" href="/admin/products/new">상품 등록</Link>
      </div>
      <div className="admin-head"><CategorySelect categories={categories} /></div>
      <AdminList columns={['상품', '브랜드', '판매가', '재고', '판매', '공개', '']} empty="이 카테고리에 상품이 없습니다" label="상품 목록" page={products} params={{ categoryId }} path="/admin/products">
        {products?.content.map((product) => (
          <tr key={product.productId}>
            <td className="is-name">{product.productName}</td>
            <td>{product.brandName}</td>
            <td>{formatWon(product.discountedPrice)}</td>
            <td>{product.stock}개</td>
            <td>{product.soldout ? '품절' : '판매 중'}</td>
            <td>{product.public ? '공개' : '비공개'}</td>
            <td>
              <div className="admin-row-actions">
                <Link className="button ghost small" href={`/admin/products/${product.productId}`}>수정</Link>
                <AdminAction
                  description={product.soldout ? `${product.productName}을(를) 다시 판매합니다.` : `${product.productName}을(를) 품절로 표시합니다. 재고 수량은 그대로입니다.`}
                  label={product.soldout ? '품절 해제' : '품절 처리'}
                  method="PATCH"
                  success={product.soldout ? '품절을 해제했습니다.' : '품절로 바꿨습니다.'}
                  title={product.soldout ? '품절을 해제할까요?' : '품절로 바꿀까요?'}
                  url={`/api/products/${product.productId}?soldout=${!product.soldout}`}
                />
                <Link className="button ghost small" href={`/admin/preorders?productId=${product.productId}`}>사전예약</Link>
              </div>
            </td>
          </tr>
        ))}
      </AdminList>
    </>
  )
}
