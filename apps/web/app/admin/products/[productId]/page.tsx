import { ProductForm } from '../../../../components/admin/product-form'
import { StateBlock } from '../../../../components/state-block'
import { getAdminProduct } from '../../../../lib/admin-fetch'
import { admitted, getCategories } from '../../../../lib/server-fetch'

interface Props { params: Promise<{ productId: string }> }

export default async function AdminEditProductPage({ params }: Props) {
  const { productId } = await params
  const [product, categories] = await admitted(`/admin/products/${productId}`, Promise.all([getAdminProduct(productId), getCategories()]))
  return (
    <>
      <div className="admin-head"><h1>상품 수정</h1></div>
      {product && categories?.length
        ? <ProductForm categories={categories} product={product} />
        : <StateBlock description="삭제된 상품이거나 잠시 연결되지 않았을 수 있습니다." title="상품을 불러오지 못했습니다" />}
    </>
  )
}
