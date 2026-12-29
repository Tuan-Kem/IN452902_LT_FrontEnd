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
export async function createEventAction(_prev: EventFormState, formData: FormData): Promise<EventFormState> {
  const session = await getSession()
  if (session?.role !== 'Admin') return { message: 'Chỉ Admin được tạo sự kiện.' }

  const values = Object.fromEntries(
    ['title', 'description', 'clubId', 'location', 'startAt', 'capacity'].map((k) => [k, String(formData.get(k) ?? '')]),
  )
  // Cùng schema với form Ch05. Hai chỗ khác vì dữ liệu đến từ FormData trên server:
  //  - capacity là chuỗi → đổi sang số
  //  - "2027-01-09T08:00" của <input type="datetime-local"> không có múi giờ; server (Vercel) chạy UTC
  //    nên gắn rõ giờ Việt Nam +07:00, nếu không sự kiện sẽ lệch 7 tiếng
  const parsed = eventFormSchema.safeParse({
    ...values,
    startAt: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(values.startAt) ? `${values.startAt}:00+07:00` : values.startAt,
    capacity: values.capacity === '' ? Number.NaN : Number(values.capacity),
  })
  if (!parsed.success) {
    const errors = z.flattenError(parsed.error).fieldErrors
    return {
      fieldErrors: Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, v?.[0]])),
      values,
    }
  }

  try {
    await serverFetch('/api/events', eventDtoSchema, {
      method: 'POST',
      body: toCreateEventDto(parsed.data),
      token: session.token,
    })
  } catch (error) {
    if (!isApiError(error)) throw error
    // 400 của server: đổi tên field DTO (name, startTime) → tên ô trong form (title, startAt)
    const fieldErrors: EventFormState['fieldErrors'] = {}
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      const formField = eventFormFieldFromDto[field as keyof typeof eventFormFieldFromDto]
      if (formField) fieldErrors[formField] = message
    }
    return { message: error.message, fieldErrors, values }
  }

  updateTag('events') // xoá cache 'events' ngay → danh sách hiện sự kiện mới (read-your-writes)
  redirect('/admin/events')
}

// Mẫu: Server Action xoá sự kiện (kiểm quyền → gọi API → updateTag)
export async function deleteEventAction(eventId: string): Promise<void> {
  const session = await getSession()
  if (session?.role !== 'Admin') throw new Error('Chỉ Admin được xoá sự kiện.')
  await serverFetch(`/api/events/${eventId}`, undefined, { method: 'DELETE', token: session.token })
  updateTag('events')
}



