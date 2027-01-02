import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from 'react'

import type { ReactNode } from 'react'

import { getUnreadNotificationCount } from '../services/notificationsService'

interface NotificationsContextValue {
    unreadCount: number
    refreshUnreadCount: () => Promise<void>
}

const NotificationsContext = createContext<
    NotificationsContextValue | undefined
>(undefined)

interface NotificationsProviderProps {
    children: ReactNode
}

export function NotificationsProvider({
    children,
}: NotificationsProviderProps) {
    const [unreadCount, setUnreadCount] = useState(0)

    const refreshUnreadCount = useCallback(async () => {
        try {
            const response = await getUnreadNotificationCount()

            setUnreadCount(response.unread_count)
        } catch {
            // Il contatore non deve bloccare la navigazione.
            setUnreadCount(0)
        }
    }, [])

    useEffect(() => {
        void refreshUnreadCount()

        const interval = window.setInterval(() => {
            void refreshUnreadCount()
        }, 60_000)

        return () => {
            window.clearInterval(interval)
        }
    }, [refreshUnreadCount])

    const contextValue = useMemo(
        () => ({
            unreadCount,
            refreshUnreadCount,
        }),
        [unreadCount, refreshUnreadCount],
    )

    return (
        <NotificationsContext.Provider value={contextValue}>
            {children}
        </NotificationsContext.Provider>
    )
}

export function useNotificationsCenter(): NotificationsContextValue {
    const context = useContext(NotificationsContext)

    if (!context) {
        throw new Error(
            'useNotificationsCenter deve essere utilizzato dentro NotificationsProvider.',
        )
    }

    return context
}