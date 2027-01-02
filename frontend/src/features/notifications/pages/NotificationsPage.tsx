import { isAxiosError } from 'axios'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'

import {
    Bell,
    CheckCheck,
    ChevronLeft,
    ChevronRight,
    Inbox,
    LoaderCircle,
    RefreshCw,
    Search,
    X,
} from 'lucide-react'

import { NotificationCard } from '../components/NotificationCard'

import { useNotificationsCenter } from '../context/NotificationsProvider'

import {
    deleteNotification,
    getNotifications,
    markAllNotificationsAsRead,
    markNotificationAsRead,
    markNotificationAsUnread,
} from '../services/notificationsService'

import type {
    Notification,
    NotificationStatus,
} from '../types/notification'

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

type NotificationTypeFilter =
    | 'all'
    | 'appointment'
    | 'payment'
    | 'staff'

interface PaginationState {
    current_page: number
    last_page: number
    from: number | null
    to: number | null
    total: number
}

const initialPagination: PaginationState = {
    current_page: 1,
    last_page: 1,
    from: null,
    to: null,
    total: 0,
}

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        const validationMessages = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()

        return (
            validationMessages[0]
            ?? error.response?.data?.message
            ?? 'Non è stato possibile completare l’operazione.'
        )
    }

    return error instanceof Error
        ? error.message
        : 'Si è verificato un errore imprevisto.'
}

const statusFilters: {
    value: NotificationStatus
    label: string
}[] = [
    {
        value: 'all',
        label: 'Tutte',
    },
    {
        value: 'unread',
        label: 'Non lette',
    },
    {
        value: 'read',
        label: 'Lette',
    },
]

export function NotificationsPage() {
    const {
        unreadCount,
        refreshUnreadCount,
    } = useNotificationsCenter()

    const [notifications, setNotifications] = useState<Notification[]>([])

    const [pagination, setPagination] =
        useState<PaginationState>(initialPagination)

    const [statusFilter, setStatusFilter] =
        useState<NotificationStatus>('all')

    const [typeFilter, setTypeFilter] =
        useState<NotificationTypeFilter>('all')

    const [searchInput, setSearchInput] = useState('')
    const [appliedSearch, setAppliedSearch] = useState('')

    const [page, setPage] = useState(1)
    const [reloadToken, setReloadToken] = useState(0)

    const [isLoading, setIsLoading] = useState(true)
    const [isMarkingAll, setIsMarkingAll] = useState(false)
    const [processingId, setProcessingId] = useState<string | null>(null)

    const [error, setError] = useState('')
    const [actionError, setActionError] = useState('')

    // ========================================
    // LOAD NOTIFICATIONS
    // ========================================

    useEffect(() => {
        let cancelled = false

        async function loadNotifications() {
            setIsLoading(true)
            setError('')

            try {
                const response = await getNotifications({
                    status: statusFilter,
                    type: typeFilter === 'all'
                        ? undefined
                        : typeFilter,
                    search: appliedSearch || undefined,
                    per_page: 20,
                    page,
                })

                if (cancelled) {
                    return
                }

                setNotifications(response.data)

                setPagination({
                    current_page: response.current_page,
                    last_page: response.last_page,
                    from: response.from,
                    to: response.to,
                    total: response.total,
                })
            } catch (requestError) {
                if (cancelled) {
                    return
                }

                setError(getErrorMessage(requestError))
            } finally {
                if (!cancelled) {
                    setIsLoading(false)
                }
            }
        }

        void loadNotifications()

        return () => {
            cancelled = true
        }
    }, [
        statusFilter,
        typeFilter,
        appliedSearch,
        page,
        reloadToken,
    ])

    // ========================================
    // SEARCH
    // ========================================

    function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        setPage(1)
        setAppliedSearch(searchInput.trim())
    }

    function handleClearSearch() {
        setSearchInput('')
        setAppliedSearch('')
        setPage(1)
    }

    // ========================================
    // FILTERS
    // ========================================

    function handleStatusChange(status: NotificationStatus) {
        setStatusFilter(status)
        setPage(1)
    }

    function handleTypeChange(type: NotificationTypeFilter) {
        setTypeFilter(type)
        setPage(1)
    }

    // ========================================
    // MARK ONE AS READ / UNREAD
    // ========================================

    async function handleToggleRead(notification: Notification) {
        if (processingId !== null) {
            return
        }

        setProcessingId(notification.id)
        setActionError('')

        try {
            if (notification.read_at === null) {
                await markNotificationAsRead(notification.id)
            } else {
                await markNotificationAsUnread(notification.id)
            }

            setReloadToken((current) => current + 1)

            await refreshUnreadCount()
        } catch (requestError) {
            setActionError(getErrorMessage(requestError))
        } finally {
            setProcessingId(null)
        }
    }

    // ========================================
    // MARK ALL AS READ
    // ========================================

    async function handleMarkAllAsRead() {
        if (unreadCount === 0 || isMarkingAll) {
            return
        }

        setIsMarkingAll(true)
        setActionError('')

        try {
            await markAllNotificationsAsRead()

            setReloadToken((current) => current + 1)

            await refreshUnreadCount()
        } catch (requestError) {
            setActionError(getErrorMessage(requestError))
        } finally {
            setIsMarkingAll(false)
        }
    }

    // ========================================
    // DELETE
    // ========================================

    async function handleDelete(notification: Notification) {
        if (processingId !== null) {
            return
        }

        setProcessingId(notification.id)
        setActionError('')

        try {
            await deleteNotification(notification.id)

            if (notifications.length === 1 && page > 1) {
                setPage((current) => current - 1)
            } else {
                setReloadToken((current) => current + 1)
            }

            await refreshUnreadCount()
        } catch (requestError) {
            setActionError(getErrorMessage(requestError))
        } finally {
            setProcessingId(null)
        }
    }

    // ========================================
    // RETRY / REFRESH
    // ========================================

    function handleRefresh() {
        setActionError('')
        setReloadToken((current) => current + 1)

        void refreshUnreadCount()
    }

    // ========================================
    // RENDER
    // ========================================

    return (
        <div className="space-y-6">

            {/* Page heading */}
            <section className="relative overflow-hidden glass-panel rounded-card p-5 sm:p-7">

                <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-violet-400/10 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-28 right-1/3 h-56 w-56 rounded-full bg-cyan-400/[0.07] blur-3xl" />

                <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">

                    <div className="flex items-start gap-4">
                        <div className="
                            flex h-12 w-12 shrink-0 items-center justify-center
                            rounded-2xl border border-violet-300/20
                            bg-gradient-to-br from-violet-400/20 to-cyan-400/10
                            text-violet-200
                        ">
                            <Bell size={23} />
                        </div>

                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200/80">
                                Centro comunicazioni
                            </p>

                            <h1 className="mt-1 text-xl font-bold tracking-tight text-content sm:text-2xl">
                                Le tue notifiche
                            </h1>

                            <p className="mt-1 max-w-xl text-xs leading-5 text-content-muted sm:text-sm">
                                Tieni sotto controllo gli aggiornamenti di appuntamenti,
                                pagamenti e attività del personale.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">

                        <div className="
                            flex items-center gap-2 rounded-xl border
                            border-violet-300/20 bg-violet-400/10
                            px-3 py-2.5
                        ">
                            <span className="h-2 w-2 rounded-full bg-violet-300" />

                            <span className="text-xs font-semibold text-violet-100">
                                {unreadCount} non {unreadCount === 1 ? 'letta' : 'lette'}
                            </span>
                        </div>

                        <button
                            type="button"
                            onClick={handleRefresh}
                            disabled={isLoading}
                            className="
                                flex h-10 items-center gap-2 rounded-xl
                                border border-outline bg-white/[0.035]
                                px-3 text-xs font-semibold text-content-muted
                                transition hover:bg-white/[0.08] hover:text-content
                                disabled:cursor-not-allowed disabled:opacity-50
                            "
                        >
                            <RefreshCw
                                size={14}
                                className={isLoading ? 'animate-spin' : ''}
                            />
                            Aggiorna
                        </button>

                    </div>

                </div>

            </section>

            {/* Summary cards */}
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">

                <div className="glass-panel rounded-2xl p-4">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs text-content-muted">
                                Da leggere
                            </p>

                            <p className="mt-1 text-2xl font-bold tabular-nums text-content">
                                {unreadCount}
                            </p>
                        </div>

                        <div className="
                            flex h-10 w-10 items-center justify-center
                            rounded-xl border border-violet-300/20
                            bg-violet-400/10 text-violet-200
                        ">
                            <Bell size={19} />
                        </div>
                    </div>
                </div>

                <div className="glass-panel rounded-2xl p-4">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs text-content-muted">
                                Risultati
                            </p>

                            <p className="mt-1 text-2xl font-bold tabular-nums text-content">
                                {pagination.total}
                            </p>
                        </div>

                        <div className="
                            flex h-10 w-10 items-center justify-center
                            rounded-xl border border-cyan-300/20
                            bg-cyan-400/10 text-cyan-200
                        ">
                            <Inbox size={19} />
                        </div>
                    </div>
                </div>

            </section>

            {/* Notification directory */}
            <section className="glass-panel rounded-card p-4 sm:p-6">

                <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">

                    <div>
                        <h2 className="text-base font-bold text-content">
                            Centro notifiche
                        </h2>

                        <p className="mt-1 text-xs text-content-muted">
                            Consulta e gestisci gli aggiornamenti del tuo account.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => void handleMarkAllAsRead()}
                        disabled={unreadCount === 0 || isMarkingAll}
                        className="
                            inline-flex min-h-10 items-center justify-center gap-2
                            rounded-xl border border-violet-300/20
                            bg-violet-400/10 px-3 py-2
                            text-xs font-semibold text-violet-100
                            transition hover:bg-violet-400/15
                            disabled:cursor-not-allowed disabled:opacity-40
                        "
                    >
                        {isMarkingAll
                            ? <LoaderCircle size={15} className="animate-spin" />
                            : <CheckCheck size={15} />}
                        Segna tutte come lette
                    </button>

                </div>

                {/* Search */}
                <form
                    onSubmit={handleSearchSubmit}
                    className="mt-5 flex flex-col gap-2 sm:flex-row"
                >
                    <div className="relative min-w-0 flex-1">

                        <Search
                            size={17}
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle"
                        />

                        <input
                            type="search"
                            value={searchInput}
                            onChange={(event) => setSearchInput(event.target.value)}
                            placeholder="Cerca nel titolo o nel messaggio..."
                            className="
                                glass-control min-h-11 w-full rounded-xl
                                py-2 pl-10 pr-10 text-sm text-content
                                outline-none placeholder:text-content-subtle
                            "
                        />

                        {searchInput && (
                            <button
                                type="button"
                                onClick={handleClearSearch}
                                aria-label="Cancella ricerca"
                                className="
                                    absolute right-3 top-1/2
                                    -translate-y-1/2 text-content-subtle
                                    transition hover:text-content
                                "
                            >
                                <X size={15} />
                            </button>
                        )}

                    </div>

                    <button
                        type="submit"
                        className="
                            min-h-11 rounded-xl border border-violet-300/20
                            bg-violet-400/15 px-5 text-xs font-semibold
                            text-violet-100 transition hover:bg-violet-400/25
                        "
                    >
                        Cerca
                    </button>
                </form>

                {/* Filters */}
                <div className="mt-5 flex flex-col gap-4 border-b border-outline pb-5 lg:flex-row lg:items-center lg:justify-between">

                    <div className="flex flex-wrap items-center gap-2">
                        {statusFilters.map((filter) => {
                            const isActive = statusFilter === filter.value

                            return (
                                <button
                                    key={filter.value}
                                    type="button"
                                    onClick={() => handleStatusChange(filter.value)}
                                    aria-pressed={isActive}
                                    className={`
                                        rounded-xl border px-3.5 py-2
                                        text-xs font-semibold transition
                                        ${isActive
                                            ? 'border-violet-300/30 bg-violet-400/15 text-violet-100'
                                            : 'border-outline bg-white/[0.02] text-content-muted hover:bg-white/[0.07] hover:text-content'
                                        }
                                    `}
                                >
                                    {filter.label}
                                    {filter.value === 'unread' && unreadCount > 0 && (
                                        <span className="ml-2 rounded-full bg-violet-300/20 px-1.5 py-0.5 text-[10px] tabular-nums">
                                            {unreadCount}
                                        </span>
                                    )}
                                </button>
                            )
                        })}
                    </div>

                    <div className="flex items-center gap-2">
                        <label
                            htmlFor="notification-type"
                            className="shrink-0 text-xs text-content-muted"
                        >
                            Categoria
                        </label>

                        <select
                            id="notification-type"
                            value={typeFilter}
                            onChange={(event) =>
                                handleTypeChange(
                                    event.target.value as NotificationTypeFilter,
                                )
                            }
                            className="
                                glass-control min-h-10 min-w-0 flex-1
                                rounded-xl px-3 py-2 text-xs text-content
                                outline-none sm:min-w-[180px] sm:flex-none
                            "
                        >
                            <option value="all">Tutte le categorie</option>
                            <option value="appointment">Appuntamenti</option>
                            <option value="payment">Pagamenti</option>
                            <option value="staff">Personale</option>
                        </select>
                    </div>

                </div>

                {/* Action error */}
                {actionError && (
                    <div
                        role="alert"
                        className="mt-4 rounded-xl border border-rose-300/20 bg-rose-400/10 px-4 py-3 text-xs text-rose-200"
                    >
                        {actionError}
                    </div>
                )}

                {/* Loading */}
                {isLoading && (
                    <div className="flex flex-col items-center justify-center gap-3 py-16">
                        <LoaderCircle
                            size={27}
                            className="animate-spin text-violet-200"
                        />

                        <p className="text-xs text-content-muted">
                            Caricamento notifiche...
                        </p>
                    </div>
                )}

                {/* Load error */}
                {!isLoading && error && (
                    <div className="flex flex-col items-center justify-center py-14 text-center">

                        <div className="
                            flex h-12 w-12 items-center justify-center
                            rounded-2xl border border-rose-300/20
                            bg-rose-400/10 text-rose-200
                        ">
                            <Bell size={21} />
                        </div>

                        <h3 className="mt-4 text-sm font-bold text-content">
                            Impossibile caricare le notifiche
                        </h3>

                        <p className="mt-2 max-w-md text-xs leading-5 text-content-muted">
                            {error}
                        </p>

                        <button
                            type="button"
                            onClick={handleRefresh}
                            className="
                                mt-5 rounded-xl border border-violet-300/20
                                bg-violet-400/10 px-4 py-2.5
                                text-xs font-semibold text-violet-100
                                transition hover:bg-violet-400/20
                            "
                        >
                            Riprova
                        </button>

                    </div>
                )}

                {/* Empty state */}
                {!isLoading && !error && notifications.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-16 text-center">

                        <div className="
                            flex h-16 w-16 items-center justify-center
                            rounded-3xl border border-white/10
                            bg-white/[0.035] text-content-subtle
                        ">
                            <Inbox size={27} />
                        </div>

                        <h3 className="mt-5 text-sm font-bold text-content">
                            {appliedSearch || statusFilter !== 'all' || typeFilter !== 'all'
                                ? 'Nessuna notifica trovata'
                                : 'Non hai ancora notifiche'}
                        </h3>

                        <p className="mt-2 max-w-sm text-xs leading-5 text-content-muted">
                            {appliedSearch || statusFilter !== 'all' || typeFilter !== 'all'
                                ? 'Prova a modificare i filtri o la ricerca.'
                                : 'Qui troverai gli aggiornamenti relativi ad appuntamenti, pagamenti e personale dello studio.'
                            }
                        </p>

                        {(appliedSearch || statusFilter !== 'all' || typeFilter !== 'all') && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchInput('')
                                    setAppliedSearch('')
                                    setStatusFilter('all')
                                    setTypeFilter('all')
                                    setPage(1)
                                }}
                                className="
                                    mt-4 rounded-xl border border-outline
                                    bg-white/[0.04] px-4 py-2
                                    text-xs font-semibold text-content-muted
                                    transition hover:bg-white/[0.08] hover:text-content
                                "
                            >
                                Rimuovi filtri
                            </button>
                        )}

                    </div>
                )}

                {/* Notification cards */}
                {!isLoading && !error && notifications.length > 0 && (
                    <div className="space-y-3 pt-5">

                        {notifications.map((notification) => (
                            <NotificationCard
                                key={notification.id}
                                notification={notification}
                                isProcessing={processingId === notification.id}
                                onToggleRead={(item) => void handleToggleRead(item)}
                                onDelete={(item) => void handleDelete(item)}
                            />
                        ))}

                    </div>
                )}

                {/* Pagination */}
                {!isLoading && !error && pagination.last_page > 1 && (
                    <div className="
                        mt-5 flex flex-col gap-3 border-t border-outline
                        pt-4 sm:flex-row sm:items-center sm:justify-between
                    ">
                        <p className="text-xs text-content-subtle">
                            Visualizzate{' '}
                            <span className="font-semibold text-content">
                                {pagination.from ?? 0}
                            </span>
                            {' '}–{' '}
                            <span className="font-semibold text-content">
                                {pagination.to ?? 0}
                            </span>
                            {' '}di{' '}
                            <span className="font-semibold text-content">
                                {pagination.total}
                            </span>
                            {' '}notifiche
                        </p>

                        <div className="flex items-center gap-2">

                            <button
                                type="button"
                                onClick={() => setPage((current) => current - 1)}
                                disabled={page <= 1}
                                aria-label="Pagina precedente"
                                className="
                                    flex h-9 w-9 items-center justify-center
                                    rounded-xl border border-outline
                                    text-content-muted transition
                                    hover:bg-white/[0.07] hover:text-content
                                    disabled:cursor-not-allowed disabled:opacity-30
                                "
                            >
                                <ChevronLeft size={17} />
                            </button>

                            <span className="min-w-[100px] text-center text-xs text-content-muted">
                                Pagina{' '}
                                <span className="font-semibold text-content">
                                    {pagination.current_page}
                                </span>
                                {' '}di{' '}
                                <span className="font-semibold text-content">
                                    {pagination.last_page}
                                </span>
                            </span>

                            <button
                                type="button"
                                onClick={() => setPage((current) => current + 1)}
                                disabled={page >= pagination.last_page}
                                aria-label="Pagina successiva"
                                className="
                                    flex h-9 w-9 items-center justify-center
                                    rounded-xl border border-outline
                                    text-content-muted transition
                                    hover:bg-white/[0.07] hover:text-content
                                    disabled:cursor-not-allowed disabled:opacity-30
                                "
                            >
                                <ChevronRight size={17} />
                            </button>

                        </div>
                    </div>
                )}

            </section>

        </div>
    )
}