'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { isApiError } from '../../shared/api/api-error'
import { serverFetch } from '../../shared/api/server-fetch'
import { tokenResponseSchema } from './dto/auth.dto'
import { loginSchema } from './model/auth.schema'
import { decodeSession, TOKEN_COOKIE } from './session'

export type LoginState = {
  message?: string
  fieldErrors?: { email?: string; password?: string }
  values?: { email: string }
}

// Chỉ chuyển tiếp tới đường dẫn nội bộ (chặn ?redirect=https://trang-la.com)
function safeRedirect(value: FormDataEntryValue | null): string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/'
}

// TODO(ch6-T4): Server Action đăng nhập (dùng với useActionState trong LoginForm). Test: actions.test.ts
//  1. Lấy email, password từ formData; kiểm tra bằng loginSchema.safeParse (schema Ch05).
//     Sai → return { fieldErrors: { email, password } (câu lỗi đầu tiên, dùng z.flattenError), values: { email } }
//  2. serverFetch('/api/auth/login', tokenResponseSchema, { method: 'POST', body }) → accessToken.
//     ApiError → return { message: error.message, values: { email } }
//  3. (await cookies()).set(TOKEN_COOKIE, accessToken, { httpOnly: true, sameSite: 'lax',
//     secure: process.env.NODE_ENV === 'production', path: '/', expires: decodeSession(accessToken)?.expiresAt })
//  4. redirect(safeRedirect(formData.get('redirect'))) — đặt NGOÀI try/catch vì redirect() "ném" để điều hướng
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


// TODO(ch6-T4): xoá cookie TOKEN_COOKIE rồi redirect('/')

export async function deleteEventAction(eventId: string): Promise<void> {
  const session = await getSession()
  if (session?.role !== 'Admin') throw new Error('Chỉ Admin được xoá sự kiện.')
  await serverFetch(`/api/events/${eventId}`, undefined, { method: 'DELETE', token: session.token })
  updateTag('events')
}
