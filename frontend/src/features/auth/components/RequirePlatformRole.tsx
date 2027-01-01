import type { ReactNode } from 'react'
import { Navigate } from 'react-router'

import { useAuth } from '../../../app/providers/AuthProvider'

interface RequirePlatformRoleProps {
    children: ReactNode
}

export function RequirePlatformRole({
    children,
}: RequirePlatformRoleProps) {
    const { user, isLoading } = useAuth()

    if (isLoading) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center">
                <p className="text-sm text-content-muted">
                    Verifica delle autorizzazioni...
                </p>
            </div>
        )
    }

    if (!user) {
        return <Navigate to="/login" replace />
    }

    if (!user.platform_roles.includes('super-admin')) {
        return <Navigate to="/dashboard" replace />
    }

    return <>{children}</>
}
