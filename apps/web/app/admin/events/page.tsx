import { AdminAction } from '../../../components/admin/admin-action'
import { AdminList } from '../../../components/admin/admin-list'
import { EventForm } from '../../../components/admin/event-form'
import { getAdminEvents, pageNumber } from '../../../lib/admin-fetch'
import { formatStamp } from '../../../lib/format'
import { admitted, getCurrentUser } from '../../../lib/server-fetch'

interface Props { searchParams: Promise<{ page?: string }> }

export default async function AdminEventsPage({ searchParams }: Props) {
  const { page } = await searchParams
  const [events, user] = await admitted('/admin/events', Promise.all([getAdminEvents(pageNumber(page)), getCurrentUser()]))
  // 이벤트 등록과 삭제는 백엔드가 매니저에게 허용하지 않는다.
  const canEdit = user?.role === 'ROLE_ADMIN'

  return (
    <>
      <div className="admin-head"><h1>이벤트</h1></div>
      <AdminList columns={['번호', '제목', '시작', '종료', '']} empty="이벤트가 없습니다" label="이벤트 목록" page={events} path="/admin/events">
        {events?.content.map((event) => (
          <tr key={event.id}>
            <td>{event.id}</td>
            <td className="is-name">{event.title}</td>
            <td>{formatStamp(event.startAt)}</td>
            <td>{formatStamp(event.endAt)}</td>
            <td>{canEdit ? <AdminAction description={`'${event.title}' 이벤트가 스토어에서 사라집니다.`} destructive label="삭제" method="DELETE" success="이벤트를 삭제했습니다." title="이벤트를 삭제할까요?" url={`/api/events/${event.id}`} /> : null}</td>
          </tr>
        ))}
      </AdminList>
      <h2>이벤트 등록</h2>
      {canEdit ? <EventForm /> : <p className="admin-note">이벤트 등록과 삭제는 관리자 계정만 할 수 있습니다.</p>}
    </>
  )
}
