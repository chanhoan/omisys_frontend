import Link from 'next/link'

import { AdminList } from '../../../components/admin/admin-list'
import { ChipFilter } from '../../../components/chip-filter'
import { getAdminOrders, pageNumber } from '../../../lib/admin-fetch'
import { formatStamp } from '../../../lib/format'
import { ORDER_STATE_NAMES, orderBadgeClass } from '../../../lib/order-state'
import { admitted } from '../../../lib/server-fetch'

const FILTERS = [{ key: 'all', label: '전체' }, ...Object.entries(ORDER_STATE_NAMES).map(([key, label]) => ({ key, label }))]

interface Props { searchParams: Promise<{ state?: string; page?: string }> }

export default async function AdminOrdersPage({ searchParams }: Props) {
  const { state, page } = await searchParams
  const orders = await admitted('/admin/orders', getAdminOrders(pageNumber(page), state))

  return (
    <>
      <h1>주문</h1>
      <ChipFilter items={FILTERS} label="주문 상태" param="state" />
      <AdminList columns={['주문번호', '주문일', '회원', '수량', '상태', '송장 번호', '']} empty="주문이 없습니다" label="주문 목록" page={orders} params={{ state }} path="/admin/orders">
        {orders?.content.map((order) => (
          <tr key={order.orderId}>
            <td>#{order.orderNo ?? order.orderId}</td>
            <td>{formatStamp(order.orderDate)}</td>
            <td>{order.userId}</td>
            <td>{order.totalQuantity}개</td>
            <td><span className={orderBadgeClass(order.orderState)}>{ORDER_STATE_NAMES[order.orderState] ?? order.orderState}</span></td>
            <td>{order.invoiceNumber ?? '-'}</td>
            <td><Link className="button ghost small" href={`/admin/deliveries?userId=${order.userId}`}>이 회원의 배송</Link></td>
          </tr>
        ))}
      </AdminList>
    </>
  )
}
