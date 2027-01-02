import { useState } from 'react'
import {
    Bell,
    ChevronDown,
    LogOut,
    Menu,
    PanelLeftClose,
    PanelLeftOpen,
    UserRound,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router'

import { useAuth } from '../../app/providers/AuthProvider'
import { useNotificationsCenter } from '../../features/notifications/context/NotificationsProvider'

interface AppHeaderProps {
    onOpenMobileMenu: () => void
    onToggleSidebar: () => void
    isSidebarCollapsed: boolean
}

const pageTitles: Record<string, string> = {
    '/dashboard': 'Dashboard',
    '/calendar': 'Calendario',
    '/patients': 'Pazienti',
    '/clinical-records': 'Cartelle cliniche',
    '/treatments': 'Trattamenti',
    '/quotes': 'Preventivi',
    '/invoices': 'Fatture',
    '/payments': 'Pagamenti',
    '/staff': 'Personale',
    '/resources': 'Sale e attrezzature',
    '/inventory': 'Magazzino',
    '/reports': 'Report',
    '/notifications': 'Notifiche',
    '/settings': 'Impostazioni',
    '/subscription': 'Abbonamento',
    '/profile': 'Il mio profilo',
    '/super-admin': 'Super Admin',
}

export function AppHeader({
    onOpenMobileMenu,
    onToggleSidebar,
    isSidebarCollapsed,
}: AppHeaderProps) {
    const { user, logout } = useAuth()
    const navigate = useNavigate()
    const location = useLocation()

    const { unreadCount } = useNotificationsCenter()

    const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false)
    const [isLoggingOut, setIsLoggingOut] = useState(false)
    const [logoutError, setLogoutError] = useState('')

    const pageTitle =
        pageTitles[location.pathname] ?? 'ClinicFlow'

    const initials = user?.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join('') || 'CF'

    async function handleLogout() {
        if (isLoggingOut) {
            return
        }

        setIsLoggingOut(true)
        setLogoutError('')

        try {
            await logout()

            navigate('/login', { replace: true })
        } catch {
            setLogoutError(
                'Disconnessione non riuscita. Riprova.',
            )
        } finally {
            setIsLoggingOut(false)
        }
    }

    return (
        <header className="sticky top-0 z-30 flex h-[76px] shrink-0 items-center justify-between gap-4 glass-header sm:px-6 lg:px-8">

            {/* Left side */}
            <div className="flex min-w-0 items-center gap-3">

                {/* Mobile menu */}
                <button
                    type="button"
                    onClick={onOpenMobileMenu}
                    aria-label="Apri navigazione"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-outline bg-white/[0.03] text-content-muted transition hover:bg-white/[0.07] hover:text-white lg:hidden"
                >
                    <Menu size={19} />
                </button>

                {/* Desktop sidebar toggle */}
                <button
                    type="button"
                    onClick={onToggleSidebar}
                    aria-label={
                        isSidebarCollapsed
                            ? 'Espandi sidebar'
                            : 'Comprimi sidebar'
                    }
                    title={
                        isSidebarCollapsed
                            ? 'Espandi sidebar'
                            : 'Comprimi sidebar'
                    }
                    className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-outline bg-white/[0.03] text-content-muted transition hover:bg-white/[0.07] hover:text-white lg:flex"
                >
                    {isSidebarCollapsed
                        ? <PanelLeftOpen size={19} />
                        : <PanelLeftClose size={19} />}
                </button>

                <div className="min-w-0">
                    <p className="truncate text-base font-bold tracking-tight text-content sm:text-lg">
                        {pageTitle}
                    </p>

                    <p className="hidden text-[11px] text-content-subtle sm:block">
                        ClinicFlow / {pageTitle}
                    </p>
                </div>

            </div>

            {/* Right side */}
            <div className="flex shrink-0 items-center gap-2 sm:gap-4">

                {/* Notifications */}
                <Link
                    to="/notifications"
                    aria-label={
                        unreadCount > 0
                            ? `Apri notifiche: ${unreadCount} non lette`
                            : 'Apri notifiche'
                    }
                    title={
                        unreadCount > 0
                            ? `${unreadCount} notifiche non lette`
                            : 'Notifiche'
                    }
                    className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-outline bg-white/[0.03] text-content-muted transition hover:bg-white/[0.07] hover:text-white"
                >
                    <Bell size={19} />

                    {unreadCount > 0 && (
                        <span className="
                            absolute -right-1.5 -top-1.5 flex h-5 min-w-5
                            items-center justify-center rounded-full
                            border-2 border-[#17152b]
                            bg-gradient-to-r from-fuchsia-400 to-violet-400
                            px-1 text-[9px] font-bold text-white shadow-lg
                        ">
                            {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                    )}
                </Link>

                {/* Profile menu */}
                <div className="relative">

                    <button
                        type="button"
                        onClick={() => setIsProfileMenuOpen((open) => !open)}
                        aria-expanded={isProfileMenuOpen}
                        aria-haspopup="menu"
                        className="flex items-center gap-2 rounded-xl border border-outline bg-white/[0.03] p-1.5 pr-2.5 transition hover:bg-white/[0.07] sm:gap-3 sm:pr-3"
                    >
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/30 bg-gradient-to-br from-fuchsia-200 via-violet-200 to-cyan-200 text-xs font-bold text-[#29244f]">
                            {initials}
                        </div>

                        <div className="hidden text-left sm:block">
                            <p className="max-w-[130px] truncate text-xs font-semibold text-content">
                                {user?.name}
                            </p>

                            <p className="max-w-[130px] truncate text-[10px] text-content-subtle">
                                {user?.email}
                            </p>
                        </div>

                        <ChevronDown
                            size={15}
                            className={`hidden text-content-subtle transition sm:block ${
                                isProfileMenuOpen ? 'rotate-180' : ''
                            }`}
                        />
                    </button>

                    {isProfileMenuOpen && (
                        <div
                            role="menu"
                            className="absolute right-0 top-full z-50 mt-3 w-64 glass-panel rounded-card p-2 shadow-2xl shadow-black/30"
                        >
                            <div className="border-b border-outline px-3 py-3">
                                <p className="truncate text-sm font-semibold text-content">
                                    {user?.name}
                                </p>

                                <p className="mt-1 truncate text-xs text-content-muted">
                                    {user?.email}
                                </p>
                            </div>

                            <Link
                                to="/profile"
                                role="menuitem"
                                onClick={() => setIsProfileMenuOpen(false)}
                                className="mt-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-content-muted transition hover:bg-white/[0.05] hover:text-white"
                            >
                                <UserRound size={17} />
                                Il mio profilo
                            </Link>

                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => void handleLogout()}
                                disabled={isLoggingOut}
                                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-rose-300 transition hover:bg-rose-500/10 disabled:opacity-50"
                            >
                                <LogOut size={17} />
                                {isLoggingOut
                                    ? 'Disconnessione...'
                                    : 'Esci da ClinicFlow'}
                            </button>

                            {logoutError && (
                                <p
                                    role="alert"
                                    className="px-3 py-2 text-xs text-rose-300"
                                >
                                    {logoutError}
                                </p>
                            )}
                        </div>
                    )}

                </div>

            </div>

        </header>
    )
}