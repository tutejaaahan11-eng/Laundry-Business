import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import { isConfigured } from '@/lib/supabase'
import type { Role } from '@/lib/types'
import { FullScreenLoader } from '@/design/ui'
import AuthScreen from '@/features/auth/AuthScreen'
import Onboarding from '@/features/auth/Onboarding'
import SetupScreen from '@/features/auth/SetupScreen'
import { OfflineBanner } from '@/pwa/OfflineBanner'

const CustomerApp = lazy(() => import('@/features/customer/CustomerApp'))
const RiderApp = lazy(() => import('@/features/rider/RiderApp'))
const DhobiApp = lazy(() => import('@/features/dhobi/DhobiApp'))
const AdminApp = lazy(() => import('@/features/admin/AdminApp'))

export const homeFor = (role: Role) =>
  role === 'admin' ? '/admin' : role === 'rider' ? '/rider' : role === 'dhobi' ? '/dhobi' : '/'

function needsOnboarding(p: { role: Role; full_name: string | null; phone: string | null; building_id: string | null; room: string | null }) {
  return p.role === 'customer' && !(p.full_name && p.phone && p.building_id && p.room)
}

function Guard({ role, children }: { role: Role; children: React.ReactNode }) {
  const { session, profile, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <FullScreenLoader />
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  if (!profile) return <FullScreenLoader />
  if (profile.role !== role) return <Navigate to={homeFor(profile.role)} replace />
  if (needsOnboarding(profile)) return <Navigate to="/onboarding" replace />
  return <>{children}</>
}

export default function App() {
  const { session, profile, loading } = useAuth()

  if (!isConfigured) return <SetupScreen />

  return (
    <>
      <OfflineBanner />
      <Suspense fallback={<FullScreenLoader />}>
        <Routes>
          <Route path="/login" element={
            loading ? <FullScreenLoader /> :
            session && profile ? <Navigate to={needsOnboarding(profile) ? '/onboarding' : homeFor(profile.role)} replace /> :
            <AuthScreen />
          } />
          <Route path="/onboarding" element={
            loading ? <FullScreenLoader /> :
            !session ? <Navigate to="/login" replace /> :
            profile && !needsOnboarding(profile) ? <Navigate to={homeFor(profile.role)} replace /> :
            <Onboarding />
          } />
          <Route path="/admin/*" element={<Guard role="admin"><AdminApp /></Guard>} />
          <Route path="/rider/*" element={<Guard role="rider"><RiderApp /></Guard>} />
          <Route path="/dhobi/*" element={<Guard role="dhobi"><DhobiApp /></Guard>} />
          <Route path="/*" element={<Guard role="customer"><CustomerApp /></Guard>} />
        </Routes>
      </Suspense>
    </>
  )
}
