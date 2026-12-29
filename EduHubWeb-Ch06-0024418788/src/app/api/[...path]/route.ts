import { revalidateTag } from 'next/cache'
import type { NextRequest } from 'next/server'
import { TOKEN_COOKIE } from '../../../features/auth/session'
import { env } from '../../../shared/config/env'

// BFF (Backend For Frontend): trình duyệt gọi /api/... CÙNG origin với trang,
// route này gắn token lấy từ cookie httpOnly rồi chuyển tiếp tới EduHub API.
// Nhờ vậy cookie là first-party, token không bao giờ lộ ra JavaScript.
// TODO(ch6-T5): viết BFF. Test: route.test.ts
//  1. const { path } = await ctx.params; path[0] === 'auth' → trả 404 (đăng nhập đi bằng Server Action)
//  2. target = new URL(`/api/${path.join('/')}`, env.API_URL); giữ query: target.search = request.nextUrl.search
//  3. token = request.cookies.get(TOKEN_COOKIE)?.value → header Authorization: Bearer <token>
//  4. fetch(target, { method, headers, body: (POST/PUT) ? await request.text() : undefined }); lỗi mạng → 503
//  5. Thành công + method khác GET + path[0] === 'registrations' → revalidateTag('events', { expire: 0 })
//  6. Trả new Response(body, { status: upstream.status, headers: { 'Content-Type': … } }) — 204 thì body null
async function proxyToApi(request: NextRequest, ctx: RouteContext<'/api/[...path]'>) {
  const { path } = await ctx.params
  // Đăng nhập/đăng xuất đi qua Server Action, không mở qua BFF
  if (path[0] === 'auth') {
    return Response.json({ status: 404, title: 'Không tìm thấy' }, { status: 404 })
  }

  const target = new URL(`/api/${path.map(encodeURIComponent).join('/')}`, env.API_URL)
  target.search = request.nextUrl.search

  const token = request.cookies.get(TOKEN_COOKIE)?.value
  const hasBody = request.method !== 'GET' && request.method !== 'DELETE'
  let upstream: Response
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers: {
        Accept: 'application/json',
        ...(hasBody ? { 'Content-Type': request.headers.get('content-type') ?? 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: hasBody ? await request.text() : undefined,
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    return Response.json(
      { status: 503, title: 'Dịch vụ tạm thời không khả dụng', detail: 'BFF không kết nối được EduHub API.' },
      { status: 503 },
    )
  }

  // Đăng ký/huỷ làm đổi số chỗ còn lại → xoá cache 'events' của Server Component
  if (upstream.ok && request.method !== 'GET' && path[0] === 'registrations') {
    revalidateTag('events', { expire: 0 })
  }

  const body = upstream.status === 204 ? null : await upstream.text()
  return new Response(body, {
    status: upstream.status,
    headers: { 'Content-Type': upstream.headers.get('content-type') ?? 'application/json' },
  })
}

export const GET = proxyToApi
export const POST = proxyToApi
export const PUT = proxyToApi
export const DELETE = proxyToApi
