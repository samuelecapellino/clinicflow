import { useState } from 'react'
import { Outlet } from 'react-router'

import { AppSidebar } from './components/AppSidebar'
import { AppHeader } from './components/AppHeader'

import { NotificationsProvider } from '../features/notifications/context/NotificationsProvider'

export function AppLayout() {
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)

    function closeMobileSidebar() {
        setIsMobileSidebarOpen(false)
    }

    return (
        <NotificationsProvider>
            <div className="flex min-h-screen bg-app-bg">

                {/* Mobile sidebar backdrop */}
                {isMobileSidebarOpen && (
                    <button
                        type="button"
                        aria-label="Chiudi navigazione"
                        onClick={closeMobileSidebar}
                        className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm lg:hidden"
                    />
                )}

                {/* Main navigation */}
                <AppSidebar
                    isMobileOpen={isMobileSidebarOpen}
                    isCollapsed={isSidebarCollapsed}
                    onClose={closeMobileSidebar}
                />

                {/* Application content */}
                <div className="flex min-h-screen min-w-0 flex-1 flex-col">

                    <AppHeader
                        onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
                        onToggleSidebar={() =>
                            setIsSidebarCollapsed((collapsed) => !collapsed)
                        }
                        isSidebarCollapsed={isSidebarCollapsed}
                    />

                    <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
                        <div className="mx-auto w-full max-w-[1600px]">
                            <Outlet />
                        </div>
                    </main>

                    <footer className="border-t border-outline px-5 py-4 text-center text-[11px] text-content-subtle">
                        © {new Date().getFullYear()} ClinicFlow. Dental Practice Management.
                    </footer>

                </div>

            </div>
        </NotificationsProvider>
    )
}