import { Navigate, Outlet, useLocation } from 'react-router'
import { ErrorState } from '../../../shared/ui/ErrorState'
import { PageContainer } from '../../../shared/ui/PageContainer'
import { Spinner } from '../../../shared/ui/Spinner'
import { useSessionRestore } from '../hooks/use-auth'
import type { Role } from '../model/member'
import { useAuthStore } from '../store'

// TODO(ch5-T5): route bảo vệ
//   - const session = useSessionRestore(); const member = useAuthStore((s) => s.member)
//   - chưa có member và session.isPending → <Spinner label="Đang kiểm tra đăng nhập…" />
//   - chưa đăng nhập → <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />
//   - có role mà member.role khác → <ErrorState error={new Error('Bạn không có quyền vào trang này.')} />
//   - còn lại → <Outlet />
// Test: src/pages/pages.test.tsx ("chưa đăng nhập mở /my-events → chuyển sang /login…")
export function ProtectedRoute({ role }: { role?: Role }) {
  const session = useSessionRestore()
  const member = useAuthStore((s) => s.member)
  const location = useLocation()

  if (!member && session.isPending) return <Spinner label="Đang kiểm tra đăng nhập…" />

  if (!member) {
    const redirect = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?redirect=${redirect}`} replace />
  }

  if (role && member.role !== role) {
    return (
      <PageContainer narrow>
        <ErrorState error={new Error('Bạn không có quyền vào trang này.')} />
      </PageContainer>
    )
  }

  return <Outlet />
}