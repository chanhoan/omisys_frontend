import Link from 'next/link'

import { AdminAction } from '../../../components/admin/admin-action'
import { AdminList } from '../../../components/admin/admin-list'
import { InvoiceForm } from '../../../components/admin/invoice-form'
import { ChipFilter } from '../../../components/chip-filter'
import { getAdminDeliveries, pageNumber } from '../../../lib/admin-fetch'
import { courierName, deliveryBadgeClass, deliveryStateLabel } from '../../../lib/delivery-state'
import { formatStamp } from '../../../lib/format'
import { admitted } from '../../../lib/server-fetch'

const FILTERS = [
  { key: 'all', label: '전체' },
  ...['READY_FOR_SHIPMENT', 'SHIPPING', 'DELIVERED', 'CANCELED'].map((key) => ({ key, label: deliveryStateLabel(key) })),
]

interface Props { searchParams: Promise<{ state?: string; userId?: string; page?: string }> }

export default async function AdminDeliveriesPage({ searchParams }: Props) {
  const { state, userId, page } = await searchParams
  const deliveries = await admitted('/admin/deliveries', getAdminDeliveries(pageNumber(page), { state, userId }))

  return (
    <>
      <h1>배송</h1>
      <ChipFilter items={FILTERS} label="배송 상태" param="state" />
      {userId ? <p className="admin-note">회원 {userId}의 배송만 보고 있습니다. <Link className="text-link" href="/admin/deliveries">전체 보기</Link></p> : null}
      <AdminList columns={['배송', '주문', '회원', '등록일', '상태', '송장', '']} empty="배송이 없습니다" label="배송 목록" page={deliveries} params={{ state, userId }} path="/admin/deliveries">
        {deliveries?.content.map((delivery) => (
          <tr key={delivery.deliveryId}>
            <td>{delivery.deliveryId}</td>
            <td>{delivery.orderId}</td>
            <td>{delivery.userId}</td>
            <td>{formatStamp(delivery.createdAt)}</td>
            <td><span className={deliveryBadgeClass(delivery.state)}>{deliveryStateLabel(delivery.state)}</span></td>
            <td>{delivery.invoiceNumber ? `${courierName(delivery.courier)} ${delivery.invoiceNumber}` : '-'}</td>
            <td>
              {delivery.state === 'READY_FOR_SHIPMENT' ? <InvoiceForm deliveryId={delivery.deliveryId} /> : null}
              {delivery.state === 'SHIPPING' ? (
                <AdminAction
                  description={`주문 ${delivery.orderId}의 배송을 완료로 바꿉니다. 되돌릴 수 없습니다.`}
                  label="배송 완료"
                  method="PATCH"
                  success="배송을 완료했습니다. 주문 상태에는 잠시 후 반영됩니다."
                  title="배송을 완료할까요?"
                  url={`/api/deliveries/${delivery.deliveryId}/state/DELIVERED`}
                />
              ) : null}
            </td>
          </tr>
        ))}
      </AdminList>
    </>
  )
}
