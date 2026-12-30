import Link from 'next/link'

import { AdminAction } from '../../../components/admin/admin-action'
import { AdminList } from '../../../components/admin/admin-list'
import { PreorderForm } from '../../../components/admin/preorder-form'
import { getAdminPreorders, getAdminProduct, pageNumber } from '../../../lib/admin-fetch'
import { formatStamp } from '../../../lib/format'
import { admitted } from '../../../lib/server-fetch'

const STATES: Record<string, string> = {
  INITIALIZED: '열기 전',
  OPEN_FOR_ORDER: '예약 받는 중',
  CANCELED: '취소',
  COMPLETED: '종료',
}

interface Props { searchParams: Promise<{ productId?: string; page?: string }> }

export default async function AdminPreordersPage({ searchParams }: Props) {
  const { productId, page } = await searchParams
  const [preorders, product] = await admitted('/admin/preorders', Promise.all([
    getAdminPreorders(pageNumber(page)),
    productId ? getAdminProduct(productId) : null,
  ]))

  return (
    <>
      <div className="admin-head"><h1>사전예약</h1></div>
      <AdminList columns={['번호', '제목', '상태', '수량', '예약 기간', '발송 예정', '']} empty="사전예약이 없습니다" label="사전예약 목록" page={preorders} params={{ productId }} path="/admin/preorders">
        {preorders?.content.map((preorder) => (
          <tr key={preorder.preOrderId}>
            <td>{preorder.preOrderId}</td>
            <td className="is-name">{preorder.preOrderTitle}</td>
            <td>{STATES[preorder.state] ?? preorder.state}</td>
            <td>{preorder.availableQuantity ?? '-'}</td>
            <td>{formatStamp(preorder.startDateTime)} – {formatStamp(preorder.endDateTime)}</td>
            <td>{formatStamp(preorder.releaseDateTime)}</td>
            <td>
              <div className="admin-row-actions">
                {preorder.state === 'INITIALIZED' ? <AdminAction description={`'${preorder.preOrderTitle}' 예약을 받기 시작합니다.`} label="열기" method="PATCH" success="사전예약을 열었습니다." title="사전예약을 열까요?" url={`/api/preorders/${preorder.preOrderId}/open`} /> : null}
                {preorder.state === 'INITIALIZED' || preorder.state === 'OPEN_FOR_ORDER' ? <AdminAction description={`'${preorder.preOrderTitle}' 사전예약을 취소합니다. 취소하면 스토어와 이 목록에서 사라집니다.`} destructive label="예약 취소" method="PATCH" success="사전예약을 취소했습니다." title="사전예약을 취소할까요?" url={`/api/preorders/${preorder.preOrderId}/cancel`} /> : null}
              </div>
            </td>
          </tr>
        ))}
      </AdminList>
      <h2>사전예약 등록</h2>
      {product
        ? <PreorderForm productId={product.productId} productName={product.productName} stock={product.stock} />
        : <p className="admin-note">{productId ? '상품을 불러오지 못했습니다. ' : ''}<Link className="text-link" href="/admin/products">상품 목록</Link>에서 사전예약을 누르면 그 상품으로 등록할 수 있습니다.</p>}
    </>
  )
}
