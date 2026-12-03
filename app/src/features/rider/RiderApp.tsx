import { useEffect } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Banknote, History as HistoryIcon, ListChecks, LogOut } from 'lucide-react'
import { IconButton, cn } from '@/design/ui'
import { useRealtimeSync } from '@/lib/realtime'
import { startQueue } from '@/lib/offlineQueue'
import { useAuth } from '@/lib/auth'
import Today from './Today'
import TaskPage from './TaskPage'
import Cash from './Cash'
import History from './History'

const TABS = [
  { to: '/rider', label: 'Today', icon: ListChecks, end: true },
  { to: '/rider/cash', label: 'Cash', icon: Banknote, end: false },
  { to: '/rider/history', label: 'History', icon: HistoryIcon, end: false },
]

export default function RiderApp() {
  const qc = useQueryClient()
  const { signOut } = useAuth()
  useRealtimeSync()
  useEffect(() => startQueue(qc), [qc])

  return (
    <div className="min-h-dvh bg-page">
      <div className="mx-auto w-full max-w-md pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
        <Routes>
          <Route index element={<Today />} />
          <Route path="task/:id" element={<TaskPage />} />
          <Route path="cash" element={<Cash />} />
          <Route path="history" element={<History />} />
          <Route path="*" element={<Navigate to="/rider" replace />} />
        </Routes>
      </div>
      <nav aria-label="Rider" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur safe-bottom">
        <ul className="mx-auto grid max-w-md grid-cols-4">
          {TABS.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink to={to} end={end}
                className={({ isActive }) => cn('flex h-[4.25rem] flex-col items-center justify-center gap-1 text-xs font-semibold', isActive ? 'text-brand' : 'text-faint')}>
                <Icon className="size-6" aria-hidden />{label}
              </NavLink>
            </li>
          ))}
          <li className="flex items-center justify-center">
            <IconButton label="Sign out" onClick={() => void signOut()}><LogOut className="size-6 text-faint" aria-hidden /></IconButton>
          </li>
        </ul>
      </nav>
    </div>
  )
}
