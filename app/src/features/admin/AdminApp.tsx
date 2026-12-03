import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import {
  Banknote, BarChart3, Building2, ClipboardList, Download, Flag, LayoutDashboard, LogOut, Menu, Settings, Shirt,
  Truck, Users, X,
} from 'lucide-react'
import { Wordmark, cn } from '@/design/ui'
import { useRealtimeSync } from '@/lib/realtime'
import { useAuth } from '@/lib/auth'
import { rpc } from '@/lib/supabase'
import Dashboard from './Dashboard'
import OrdersPage from './OrdersPage'
import AdminOrderDetail from './AdminOrderDetail'
import Dispatch from './Dispatch'
import IssuesPage from './IssuesPage'
import CatalogPage from './CatalogPage'
import SettingsPage from './SettingsPage'
import BuildingsPage from './BuildingsPage'
import UsersPage from './UsersPage'
import Payouts from './Payouts'
import CashPage from './CashPage'
import ExportPage from './ExportPage'

const NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList, end: false },
  { to: '/admin/dispatch', label: 'Dispatch', icon: Truck, end: false },
  { to: '/admin/issues', label: 'Issues & claims', icon: Flag, end: false },
  { to: '/admin/payouts', label: 'Payouts & scores', icon: BarChart3, end: false },
  { to: '/admin/cash', label: 'Cash', icon: Banknote, end: false },
  { to: '/admin/catalog', label: 'Catalog & prices', icon: Shirt, end: false },
  { to: '/admin/buildings', label: 'Buildings', icon: Building2, end: false },
  { to: '/admin/users', label: 'Users & dhobis', icon: Users, end: false },
  { to: '/admin/settings', label: 'Slots & settings', icon: Settings, end: false },
  { to: '/admin/export', label: 'Export', icon: Download, end: false },
]

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ul className="space-y-1">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <li key={to}>
          <NavLink to={to} end={end} onClick={onNavigate}
            className={({ isActive }) => cn('flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors',
              isActive ? 'bg-ink text-white' : 'text-ink-soft hover:bg-sky')}>
            <Icon className="size-5" aria-hidden />{label}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}

export default function AdminApp() {
  useRealtimeSync()
  const { signOut, profile } = useAuth()
  const [open, setOpen] = useState(false)

  // close finished orders that were never rated (safe, idempotent)
  useEffect(() => { void rpc('auto_complete_old_orders').catch(() => {}) }, [])

  return (
    <div className="min-h-dvh bg-page md:grid md:grid-cols-[17rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-line bg-surface p-4 md:flex">
        <Wordmark className="px-2 pt-2" />
        <nav aria-label="Admin" className="flex-1 overflow-y-auto"><NavList /></nav>
        <div className="space-y-2 border-t border-line pt-4">
          <p className="truncate px-2 text-sm font-semibold">{profile?.full_name ?? 'Admin'}</p>
          <button type="button" onClick={() => void signOut()} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-sky">
            <LogOut className="size-5" aria-hidden /> Sign out
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface/95 px-3 backdrop-blur md:hidden safe-top">
        <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="flex size-11 items-center justify-center rounded-full hover:bg-sky"><Menu className="size-6" aria-hidden /></button>
        <Wordmark />
      </header>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
          <div className="relative h-full w-72 max-w-[85%] overflow-y-auto bg-surface p-4 safe-top">
            <div className="mb-4 flex items-center justify-between">
              <Wordmark />
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="flex size-11 items-center justify-center rounded-full hover:bg-sky"><X className="size-5" aria-hidden /></button>
            </div>
            <NavList onNavigate={() => setOpen(false)} />
            <button type="button" onClick={() => void signOut()} className="mt-4 flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-sky">
              <LogOut className="size-5" aria-hidden /> Sign out
            </button>
          </div>
        </div>
      )}

      <main className="min-w-0 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto w-full max-w-6xl">
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="orders/:id" element={<AdminOrderDetail />} />
            <Route path="dispatch" element={<Dispatch />} />
            <Route path="issues" element={<IssuesPage />} />
            <Route path="payouts" element={<Payouts />} />
            <Route path="cash" element={<CashPage />} />
            <Route path="catalog" element={<CatalogPage />} />
            <Route path="buildings" element={<BuildingsPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="export" element={<ExportPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  )
}
