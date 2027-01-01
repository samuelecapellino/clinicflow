import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'

import { useAuth } from '../../../app/providers/AuthProvider'

interface RequireAuthProps {
    children: ReactNode
}

export function RequireAuth({ children }: RequireAuthProps) {
    const { user, isLoading } = useAuth()
    const location = useLocation()

    if (isLoading) {
        return (
            <main className="flex min-h-screen items-center justify-center">
                <p className="text-sm text-content-muted">
                    Verifica della sessione in corso...
                </p>
            </main>
        )
    }

    if (!user) {
        return (
            <Navigate
                to="/login"
                replace
                state={{ from: location }}
            />
        )
    }

    if (!user.email_verified_at) {
        return (
            <Navigate
                to="/verify-email?required=1"
                replace
            />
        )
    }

    return <>{children}</>
}
