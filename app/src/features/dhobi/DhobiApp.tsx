import { useEffect } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { CheckCheck, Inbox, LogOut, WashingMachine } from 'lucide-react'
import { IconButton, cn } from '@/design/ui'
import { useRealtimeSync } from '@/lib/realtime'
import { startQueue } from '@/lib/offlineQueue'
import { useAuth } from '@/lib/auth'
import Incoming from './Incoming'
import InProcess from './InProcess'
import Done from './Done'
import ReceiveFlow from './ReceiveFlow'
import WorkOrder from './WorkOrder'

const TABS = [
  { to: '/dhobi', label: 'Incoming', icon: Inbox, end: true },
  { to: '/dhobi/work', label: 'In process', icon: WashingMachine, end: false },
  { to: '/dhobi/done', label: 'Done', icon: CheckCheck, end: false },
]

export default function DhobiApp() {
  const qc = useQueryClient()
  const { signOut } = useAuth()
  useRealtimeSync()
  useEffect(() => startQueue(qc), [qc])

  return (
    <div className="min-h-dvh bg-page">
      <div className="mx-auto w-full max-w-2xl pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
        <Routes>
          <Route index element={<Incoming />} />
          <Route path="receive/:id" element={<ReceiveFlow />} />
          <Route path="work" element={<InProcess />} />
          <Route path="work/:id" element={<WorkOrder />} />
          <Route path="done" element={<Done />} />
          <Route path="*" element={<Navigate to="/dhobi" replace />} />
        </Routes>
      </div>
      <nav aria-label="Dhobi" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur safe-bottom">
        <ul className="mx-auto grid max-w-2xl grid-cols-4">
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
