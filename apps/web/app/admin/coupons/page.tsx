import { formatWon } from '@omi/domain'

import { AdminAction } from '../../../components/admin/admin-action'
import { AdminList } from '../../../components/admin/admin-list'
import { CouponForm } from '../../../components/admin/coupon-form'
import { getAdminCoupons, getAdminEvents, pageNumber } from '../../../lib/admin-fetch'
import { formatCouponDate } from '../../../lib/format'
import { admitted } from '../../../lib/server-fetch'

interface Props { searchParams: Promise<{ page?: string }> }

export default async function AdminCouponsPage({ searchParams }: Props) {
  const { page } = await searchParams
  const [coupons, events] = await admitted('/admin/coupons', Promise.all([getAdminCoupons(pageNumber(page)), getAdminEvents(0)]))

  return (
    <>
      <div className="admin-head"><h1>쿠폰</h1></div>
      <AdminList columns={['번호', '이름', '할인', '수량', '기간', '']} empty="쿠폰이 없습니다" label="쿠폰 목록" page={coupons} path="/admin/coupons">
        {coupons?.content.map((coupon) => (
          <tr key={coupon.couponId}>
            <td>{coupon.couponId}</td>
            <td className="is-name">{coupon.name}</td>
            <td>{coupon.discountType === 'PERCENTAGE' ? `${coupon.discountValue}%` : formatWon(coupon.discountValue)}</td>
            <td>{coupon.quantity ?? '-'}</td>
            <td>{formatCouponDate(coupon.startDate)} – {formatCouponDate(coupon.endDate)}</td>
            <td><AdminAction description={`'${coupon.name}' 쿠폰을 삭제합니다. 이미 받은 회원도 쓰지 못할 수 있습니다.`} destructive label="삭제" method="DELETE" success="쿠폰을 삭제했습니다." title="쿠폰을 삭제할까요?" url={`/api/coupons/${coupon.couponId}`} /></td>
          </tr>
        ))}
      </AdminList>
      <h2>쿠폰 등록</h2>
      {/* shortcut: 최근 이벤트 20개에서만 고른다. 이벤트가 더 쌓이면 검색이 필요하다. */}
      {events?.content.length
        ? <CouponForm events={events.content} />
        : <p className="admin-note">{events ? '쿠폰은 이벤트에 연결됩니다. 이벤트를 먼저 등록하세요.' : '이벤트를 불러오지 못해 등록할 수 없습니다. 잠시 후 새로고침해주세요.'}</p>}
    </>
  )
}
