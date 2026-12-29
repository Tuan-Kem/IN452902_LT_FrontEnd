'use server'

import { updateTag } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { isApiError } from '../../shared/api/api-error'
import { serverFetch } from '../../shared/api/server-fetch'
import { getSession } from '../auth/session.server'
import { eventDtoSchema } from './dto/event.dto'
import { eventFormSchema, type EventFormInput } from './model/event-form.schema'
import { eventFormFieldFromDto, toCreateEventDto } from './model/event.mapper'

export type EventFormState = {
  message?: string
  fieldErrors?: Partial<Record<keyof EventFormInput, string>>
  values?: Record<string, string>
}

// TODO(ch6-T6): Server Action tạo sự kiện (form: features/events/components/EventForm.tsx)
//  1. Kiểm tra quyền: (await getSession())?.role === 'Admin', nếu không → return { message: 'Chỉ Admin được tạo sự kiện.' }
//     (Server Action gọi được bằng POST trực tiếp — không chỉ dựa vào proxy.ts)
//  2. Đọc 6 ô từ formData; kiểm tra bằng eventFormSchema (schema Ch05). Hai lưu ý:
//     capacity là chuỗi → Number(...); startAt "2027-01-09T08:00" không có múi giờ → gắn ":00+07:00" (server chạy UTC)
//     Sai → return { fieldErrors (z.flattenError), values }
//  3. serverFetch('/api/events', eventDtoSchema, { method: 'POST', body: toCreateEventDto(data), token: session.token })
//     ApiError 400 → đổi tên field server → tên ô form bằng eventFormFieldFromDto; return { message, fieldErrors, values }
//  4. updateTag('events') rồi redirect('/admin/events')
// Kiểm chứng: e2e/admin.spec.ts
export async function getEvents(query: EventQuery): Promise<Paged<EventItem>> {
  'use cache'
  cacheLife('minutes') // danh sách đổi khi có người đăng ký → giữ ngắn
  cacheTag('events')
  const page = await serverFetch('/api/events', pagedSchema(eventDtoSchema), { query: toEventQueryDto(query) })
  return { ...page, items: page.items.map(toEvent) }
}
// Mẫu: Server Action xoá sự kiện (kiểm quyền → gọi API → updateTag)
// Không tìm thấy → null (trang gọi notFound()); lỗi khác ném tiếp cho error.tsx
export async function getEvent(id: string): Promise<EventItem | null> {
  'use cache'
  cacheLife('minutes')
  cacheTag('events', `event-${id}`)
  try {
    return toEvent(await serverFetch(`/api/events/${id}`, eventDtoSchema))
  } catch (error) {
    if (isApiError(error) && error.code === 'not_found') return null
    throw error
  }
}



