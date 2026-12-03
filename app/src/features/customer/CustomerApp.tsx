import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { HelpCircle, Home as HomeIcon, ReceiptText, UserRound } from 'lucide-react'
import { cn } from '@/design/ui'
import { useRealtimeSync } from '@/lib/realtime'
import Home from './Home'
import Book from './Book'
import Orders from './Orders'
import OrderDetailPage from './OrderDetail'
import IssueForm from './IssueForm'
import Help from './Help'
import Profile from './Profile'

const TABS = [
  { to: '/', label: 'Home', icon: HomeIcon, end: true },
  { to: '/orders', label: 'Orders', icon: ReceiptText, end: false },
  { to: '/help', label: 'Help', icon: HelpCircle, end: false },
  { to: '/profile', label: 'Profile', icon: UserRound, end: false },
]

export default function CustomerApp() {
  useRealtimeSync()
  const { pathname } = useLocation()
  const focused = pathname.startsWith('/book') || /^\/orders\/[^/]+\/issue/.test(pathname)

  return (
    <div className="min-h-dvh bg-page">
      <div className={cn('mx-auto w-full max-w-md', !focused && 'pb-[calc(5.5rem+env(safe-area-inset-bottom))]')}>
        <Routes>
          <Route index element={<Home />} />
          <Route path="book" element={<Book />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderDetailPage />} />
          <Route path="orders/:id/issue" element={<IssueForm />} />
          <Route path="help" element={<Help />} />
          <Route path="profile" element={<Profile />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>

      {!focused && (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur safe-bottom">
          <ul className="mx-auto grid max-w-md grid-cols-4">
            {TABS.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink to={to} end={end}
                  className={({ isActive }) => cn('flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors', isActive ? 'text-brand' : 'text-faint')}>
                  <Icon className="size-6" aria-hidden />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}
