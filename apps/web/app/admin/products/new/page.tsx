import { ProductForm } from '../../../../components/admin/product-form'
import { StateBlock } from '../../../../components/state-block'
import { getCategories } from '../../../../lib/server-fetch'

export default async function AdminNewProductPage() {
  const categories = await getCategories()
  return (
    <>
      <div className="admin-head"><h1>상품 등록</h1></div>
      {categories?.length
        ? <ProductForm categories={categories} />
        : <StateBlock description="잠시 후 새로고침해주세요." title="카테고리를 불러오지 못했습니다" />}
    </>
  )
}
