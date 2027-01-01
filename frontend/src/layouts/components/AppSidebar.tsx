import type { LucideIcon } from 'lucide-react'
import {
    Activity,
    BarChart3,
    Bell,
    CalendarDays,
    ClipboardList,
    CreditCard,
    FileText,
    LayoutDashboard,
    Package,
    Receipt,
    Settings,
    ShieldCheck,
    Stethoscope,
    Users,
    UserRound,
    Warehouse,
    X,
} from 'lucide-react'

import { Link, NavLink } from 'react-router'
import { useAuth } from '../../app/providers/AuthProvider'

interface AppSidebarProps {
    isMobileOpen: boolean
    isCollapsed: boolean
    onClose: () => void
}

interface NavigationItem {
    label: string
    to: string
    icon: LucideIcon
    platformOnly?: boolean
}

interface NavigationGroup {
    label: string
    items: NavigationItem[]
}

const navigationGroups: NavigationGroup[] = [
    {
        label: 'Principale',
        items: [
            {
                label: 'Dashboard',
                to: '/dashboard',
                icon: LayoutDashboard,
            },
            {
                label: 'Calendario',
                to: '/calendar',
                icon: CalendarDays,
            },
        ],
    },
    {
        label: 'Gestione clinica',
        items: [
            {
                label: 'Pazienti',
                to: '/patients',
                icon: Users,
            },
            {
                label: 'Cartelle cliniche',
                to: '/clinical-records',
                icon: ClipboardList,
            },
            {
                label: 'Trattamenti',
                to: '/treatments',
                icon: Stethoscope,
            },
        ],
    },
    {
        label: 'Amministrazione',
        items: [
            {
                label: 'Preventivi',
                to: '/quotes',
                icon: FileText,
            },
            {
                label: 'Fatture',
                to: '/invoices',
                icon: Receipt,
            },
            {
                label: 'Pagamenti',
                to: '/payments',
                icon: CreditCard,
            },
        ],
    },
    {
        label: 'Gestione studio',
        items: [
            {
                label: 'Personale',
                to: '/staff',
                icon: UserRound,
            },
            {
                label: 'Sale e attrezzature',
                to: '/resources',
                icon: Warehouse,
            },
            {
                label: 'Magazzino',
                to: '/inventory',
                icon: Package,
            },
        ],
    },
    {
        label: 'Controllo e analisi',
        items: [
            {
                label: 'Report',
                to: '/reports',
                icon: BarChart3,
            },
            {
                label: 'Notifiche',
                to: '/notifications',
                icon: Bell,
            },
        ],
    },
    {
        label: 'Configurazione',
        items: [
            {
                label: 'Impostazioni',
                to: '/settings',
                icon: Settings,
            },
            {
                label: 'Abbonamento',
                to: '/subscription',
                icon: CreditCard,
            },
        ],
    },
    {
        label: 'Account',
        items: [
            {
                label: 'Il mio profilo',
                to: '/profile',
                icon: UserRound,
            },
        ],
    },
    {
        label: 'Piattaforma',
        items: [
            {
                label: 'Super Admin',
                to: '/super-admin',
                icon: ShieldCheck,
                platformOnly: true,
            },
        ],
    },
]

export function AppSidebar({
    isMobileOpen,
    isCollapsed,
    onClose,
}: AppSidebarProps) {
    const { user } = useAuth()

    const visibleGroups = navigationGroups
        .map((group) => ({
            ...group,
            items: group.items.filter(
                (item) =>
                    !item.platformOnly ||
                    user?.platform_roles?.includes('super-admin'),
            ),
        }))
        .filter((group) => group.items.length > 0)

    return (
        <aside
            className={`
                fixed inset-y-0 left-0 z-50
                flex w-[280px] shrink-0 flex-col
                glass-sidebar
                transition-all duration-300
                lg:sticky lg:top-0 lg:h-screen lg:translate-x-0
                ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}
                ${isCollapsed ? 'lg:w-[84px]' : 'lg:w-[272px]'}
            `}
        >
            {/* Brand */}
            <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-outline px-5">
                <Link
                    to="/dashboard"
                    onClick={onClose}
                    className="flex min-w-0 items-center gap-3"
                >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/30 bg-gradient-to-br from-fuchsia-200 via-violet-200 to-cyan-200 text-[#29244f] shadow-lg shadow-violet-500/20">
                        <Activity size={21} />
                    </div>

                    <span
                        className={`text-lg font-bold tracking-tight ${isCollapsed ? 'lg:hidden' : ''
                            }`}
                    >
                        Clinic<span className="text-violet-400">Flow</span>
                    </span>
                </Link>

                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Chiudi menu"
                    className="rounded-lg p-2 text-content-muted transition hover:bg-white/10 hover:text-white lg:hidden"
                >
                    <X size={19} />
                </button>
            </div>

            {/* Workspace */}
            <div
                className={`border-b border-outline px-4 py-4 ${isCollapsed ? 'lg:hidden' : ''
                    }`}
            >
                <div className="glass-panel-violet rounded-xl p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                        Workspace
                    </p>

                    <p className="mt-1 truncate text-sm font-semibold text-content">
                        ClinicFlow
                    </p>

                    <p className="mt-1 text-[11px] text-content-muted">
                        Dental Practice
                    </p>
                </div>
            </div>

            {/* Navigation */}
            <nav
                aria-label="Navigazione principale"
                className="min-h-0 flex-1 space-y-6 overflow-y-auto px-3 py-5"
            >
                {visibleGroups.map((group) => (
                    <div key={group.label}>
                        <p
                            className={`mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-content-subtle ${isCollapsed ? 'lg:hidden' : ''
                                }`}
                        >
                            {group.label}
                        </p>

                        <div className="space-y-1">
                            {group.items.map((item) => {
                                const Icon = item.icon

                                return (
                                    <NavLink
                                        key={item.to}
                                        to={item.to}
                                        end={item.to === '/dashboard'}
                                        onClick={onClose}
                                        title={isCollapsed ? item.label : undefined}
                                        aria-label={item.label}
                                        className={({ isActive }) => `
                                            group relative flex min-h-11 items-center gap-3
                                            overflow-hidden rounded-xl border px-3 py-2.5
                                            text-sm font-medium
                                            transition-all duration-200
                                            ${isActive
                                                ? 'border-white/30 bg-gradient-to-r from-fuchsia-300/20 via-violet-300/25 to-cyan-300/20 text-white shadow-lg shadow-violet-900/20 ring-1 ring-white/10 backdrop-blur-xl'
                                                : 'border-transparent text-content-muted hover:border-white/10 hover:bg-white/10 hover:text-white'
                                            }
                                            ${isCollapsed
                                                ? 'lg:justify-center lg:px-2'
                                                : ''
                                            }
                                        `}
                                    >
                                        {({ isActive }) => (
                                            <>
                                                {isActive && (
                                                    <span
                                                        aria-hidden="true"
                                                        className="absolute inset-y-2 left-0 w-1 rounded-full bg-gradient-to-b from-fuchsia-200 via-violet-200 to-cyan-200 shadow-[0_0_12px_rgba(196,181,253,0.8)]"
                                                    />
                                                )}

                                                <Icon
                                                    size={19}
                                                    strokeWidth={isActive ? 2.2 : 1.9}
                                                    className={`relative z-10 shrink-0 transition-colors ${isActive
                                                            ? 'text-cyan-100'
                                                            : 'text-current'
                                                        }`}
                                                />

                                                <span
                                                    className={`relative z-10 truncate ${isCollapsed
                                                            ? 'lg:hidden'
                                                            : ''
                                                        }`}
                                                >
                                                    {item.label}
                                                </span>

                                                {isActive && !isCollapsed && (
                                                    <span
                                                        aria-hidden="true"
                                                        className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-200 shadow-[0_0_8px_rgba(103,232,249,0.9)]"
                                                    />
                                                )}
                                            </>
                                        )}
                                    </NavLink>
                                )
                            })}
                        </div>
                    </div>
                ))}
            </nav>

            {/* Footer */}
            <div className="shrink-0 border-t border-outline p-4">
                <div
                    className={`flex items-center gap-3 ${isCollapsed ? 'lg:justify-center' : ''
                        }`}
                >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-500/10 text-emerald-400">
                        <Activity size={17} />
                    </div>

                    <div className={isCollapsed ? 'lg:hidden' : ''}>
                        <p className="text-xs font-semibold text-content">
                            ClinicFlow
                        </p>

                        <p className="mt-0.5 text-[10px] text-content-subtle">
                            Portfolio Edition
                        </p>
                    </div>
                </div>
            </div>
        </aside>
    )
}
