import { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  LayoutDashboard, Inbox, FileBarChart2, Users, Building2,
  ClipboardList, Star, Archive,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { resolveAvatarUrl } from '../../services/photoService'
import type { LucideIcon } from 'lucide-react'

interface TabItem {
  path: string
  icon: LucideIcon
  label: string
}

const REPORT_MENU: Record<string, { label: string; path: string; icon: LucideIcon }[]> = {
  helpdesk: [
    { label: 'Laporan', path: '/reports', icon: FileBarChart2 },
    { label: 'Arsip', path: '/arsip', icon: Archive },
  ],
  admin: [
    { label: 'Laporan', path: '/admin/reports', icon: FileBarChart2 },
    { label: 'Arsip', path: '/arsip', icon: Archive },
  ],
  executive: [
    { label: 'Laporan', path: '/executive/reports', icon: FileBarChart2 },
    { label: 'Arsip', path: '/arsip', icon: Archive },
  ],
}

const TABS: Record<string, TabItem[]> = {
  helpdesk: [
    { path: '/dashboard', icon: LayoutDashboard, label: 'Beranda' },
    { path: '/inbox', icon: Inbox, label: 'Tiket' },
    { path: '/reports', icon: FileBarChart2, label: 'Laporan' },
  ],
  admin: [
    { path: '/admin', icon: LayoutDashboard, label: 'Beranda' },
    { path: '/admin/users', icon: Users, label: 'Pengguna' },
    { path: '/admin/master-data', icon: Building2, label: 'Data' },
    { path: '/admin/reports', icon: FileBarChart2, label: 'Laporan' },
    { path: '/admin/ratings', icon: Star, label: 'Nilai' },
  ],
  pm: [
    { path: '/dashboard', icon: LayoutDashboard, label: 'Beranda' },
    { path: '/command-center', icon: Inbox, label: 'Command' },
  ],
  teknisi: [
    { path: '/tugas', icon: ClipboardList, label: 'Tugas' },
  ],
  executive: [
    { path: '/executive', icon: LayoutDashboard, label: 'Beranda' },
    { path: '/executive/inbox', icon: Inbox, label: 'Tiket' },
    { path: '/executive/reports', icon: FileBarChart2, label: 'Laporan' },
  ],
  customer: [
    { path: '/customer', icon: LayoutDashboard, label: 'Beranda' },
    { path: '/customer/report', icon: FileBarChart2, label: 'Lapor' },
  ],
}

export default function BottomTabs({ role }: { role: string }) {
  const tabs = TABS[role] || TABS.helpdesk
  const menu = REPORT_MENU[role]
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [resolvedAvatar, setResolvedAvatar] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    resolveAvatarUrl(user?.avatar_url).then(setResolvedAvatar)
  }, [user?.avatar_url])
  useEffect(() => { setMenuOpen(false) }, [location.pathname])

  const initials = (user?.full_name || 'U').split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase()

  const isMenuPath = (path: string) => !!menu?.some((m) => m.path === path) && !!menu?.some((m) => m.path === location.pathname)
  const activePath = tabs.find(t =>
    t.path === '/customer'
      ? location.pathname.startsWith('/customer') && !location.pathname.startsWith('/customer/report')
      : location.pathname === t.path || isMenuPath(t.path)
  )?.path || tabs[0].path
  const profileActive = location.pathname === '/profile'

  return (
    <>
      {menuOpen && menu && (
        <div className="fixed inset-0 z-50" onClick={() => setMenuOpen(false)}>
          <div className="absolute bottom-16 left-1/2 -translate-x-1/2 min-w-[170px] rounded-xl border border-border bg-card shadow-lg overflow-hidden" onClick={(e) => e.stopPropagation()}>
            {menu.map((m) => {
              const Icon = m.icon
              const active = location.pathname === m.path
              return (
                <button
                  key={m.path}
                  onClick={() => { navigate(m.path); setMenuOpen(false) }}
                  className={`flex w-full items-center gap-2 px-4 py-3 text-sm transition-colors ${active ? 'bg-foreground text-primary-foreground font-semibold' : 'text-foreground hover:bg-accent'}`}
                >
                  <Icon className="h-4 w-4" /> {m.label}
                </button>
              )
            })}
          </div>
        </div>
      )}
      <nav className="fixed bottom-0 inset-x-0 z-50 border-t border-border bg-background/80 backdrop-blur-xl safe-area-pb">
        <div className="grid grid-flow-col auto-cols-fr h-14">
          {tabs.map((tab) => {
            const active = activePath === tab.path && !profileActive
            const Icon = tab.icon
            const hasMenu = !!menu && menu.some((m) => m.path === tab.path)
            return (
              <button
                key={tab.path}
                onClick={() => hasMenu ? setMenuOpen((o) => !o) : navigate(tab.path)}
                className="relative flex flex-col items-center justify-center gap-0.5 outline-none tap-highlight-transparent"
              >
                <span className="relative flex justify-center">
                  {active && (
                    <motion.div
                      layoutId="tab-indicator"
                      className="absolute -top-3 left-1/2 -ml-4 h-[2px] w-8 rounded-full bg-foreground"
                      transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                    />
                  )}
                  <Icon
                    className={`h-5 w-5 transition-colors duration-200 ${
                      active ? 'text-foreground' : 'text-muted-foreground'
                    }`}
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                </span>
                <span
                  className={`w-full truncate px-0.5 text-[10px] leading-none text-center transition-colors duration-200 ${
                    active ? 'text-foreground font-semibold' : 'text-muted-foreground'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            )
          })}

          <button
            onClick={() => { setMenuOpen(false); navigate('/profile') }}
            className="relative flex flex-col items-center justify-center gap-0.5 outline-none tap-highlight-transparent"
          >
            <span className="relative flex justify-center">
              {profileActive && (
                <motion.div
                  layoutId="tab-indicator"
                  className="absolute -top-3 left-1/2 -ml-4 h-[2px] w-8 rounded-full bg-foreground"
                  transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                />
              )}
              {resolvedAvatar ? (
                <img src={resolvedAvatar} alt="Avatar" className={`h-6 w-6 rounded-full object-cover border ${profileActive ? 'border-foreground' : 'border-border'}`} />
              ) : (
                <div className="h-6 w-6 rounded-full bg-gradient-to-br from-foreground to-foreground/60 grid place-items-center text-background text-[9px] font-bold">
                  {initials}
                </div>
              )}
            </span>
            <span
              className={`text-[10px] leading-none transition-colors duration-200 ${
                profileActive ? 'text-foreground font-semibold' : 'text-muted-foreground'
              }`}
            >
              Profil
            </span>
          </button>
        </div>
      </nav>
    </>
  )
}
