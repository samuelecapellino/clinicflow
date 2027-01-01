import { useEffect, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { isAxiosError } from 'axios'
import {
    AlertCircle,
    ArrowDownUp,
    CalendarClock,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock3,
    Euro,
    FolderOpen,
    Package,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    ShieldAlert,
    Warehouse,
} from 'lucide-react'

import {
    getInventoryCategories,
    getInventoryItems,
    getInventorySummary,
    getStockMovements,
    updateInventoryCategoryStatus,
    updateInventoryItemStatus,
} from '../services/inventoryService'

import type {
    ExpiryFilter,
    InventoryCategory,
    InventoryDirectoryFilters,
    InventoryItem,
    InventoryStatus,
    InventorySummary,
    PaginatedInventoryResponse,
    StockMovement,
    StockMovementType,
    StockStatus,
} from '../types/inventory'

import { InventoryCategoryFormModal } from '../components/InventoryCategoryFormModal'
import { InventoryItemFormModal } from '../components/InventoryItemFormModal'
import { StockMovementFormModal } from '../components/StockMovementFormModal'

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

type InventorySection = 'items' | 'categories' | 'movements'

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

const movementLabels: Record<StockMovementType, string> = {
    purchase: 'Acquisto',
    usage: 'Utilizzo',
    return: 'Reso',
    adjustment_in: 'Rettifica positiva',
    adjustment_out: 'Rettifica negativa',
    initial_stock: 'Giacenza iniziale',
}

const movementStyles: Record<StockMovementType, string> = {
    purchase: 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200',
    usage: 'border-amber-300/20 bg-amber-400/10 text-amber-200',
    return: 'border-cyan-300/20 bg-cyan-400/10 text-cyan-200',
    adjustment_in: 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200',
    adjustment_out: 'border-rose-300/20 bg-rose-400/10 text-rose-200',
    initial_stock: 'border-violet-300/20 bg-violet-400/10 text-violet-200',
}

const movementIsPositive = (type: StockMovementType) =>
    ['purchase', 'return', 'adjustment_in', 'initial_stock'].includes(type)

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

function formatCurrency(value: number | string | null | undefined): string {
    if (value === null || value === undefined || value === '') {
        return '—'
    }

    const amount = Number(value)

    if (!Number.isFinite(amount)) {
        return '—'
    }

    return new Intl.NumberFormat('it-IT', {
        style: 'currency',
        currency: 'EUR',
    }).format(amount)
}

function formatQuantity(value: number | string): string {
    const amount = Number(value)

    if (!Number.isFinite(amount)) {
        return '—'
    }

    return amount.toLocaleString('it-IT', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 3,
    })
}

function formatDate(value: string | null | undefined): string {
    if (!value) {
        return '—'
    }

    const date = new Date(`${value.slice(0, 10)}T00:00:00`)

    if (Number.isNaN(date.getTime())) {
        return '—'
    }

    return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    }).format(date)
}

function formatDateTime(value: string | null | undefined): string {
    if (!value) {
        return '—'
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return '—'
    }

    return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date)
}

function getExpirationStatus(
    expirationDate: string | null,
): 'expired' | 'expiring' | 'normal' {
    if (!expirationDate) {
        return 'normal'
    }

    const expiry = new Date(`${expirationDate}T00:00:00`)
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const limit = new Date(today)
    limit.setDate(limit.getDate() + 30)

    if (expiry < today) {
        return 'expired'
    }

    if (expiry <= limit) {
        return 'expiring'
    }

    return 'normal'
}

function StockStatusBadge({ item }: { item: InventoryItem }) {
    const stock = Number(item.current_stock)
    const minimum = Number(item.minimum_stock)

    if (stock <= 0) {
        return (
            <span className="inline-flex whitespace-nowrap rounded-full border border-rose-300/20 bg-rose-400/10 px-2.5 py-1 text-[10px] font-semibold text-rose-200">
                Esaurito
            </span>
        )
    }

    if (stock <= minimum) {
        return (
            <span className="inline-flex whitespace-nowrap rounded-full border border-amber-300/20 bg-amber-400/10 px-2.5 py-1 text-[10px] font-semibold text-amber-200">
                Scorta bassa
            </span>
        )
    }

    return (
        <span className="inline-flex whitespace-nowrap rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-200">
            Disponibile
        </span>
    )
}

function ExpirationBadge({
    expirationDate,
}: {
    expirationDate: string | null
}) {
    const status = getExpirationStatus(expirationDate)

    if (!expirationDate) {
        return null
    }

    if (status === 'expired') {
        return (
            <span className="inline-flex rounded-full border border-rose-300/20 bg-rose-400/10 px-2 py-1 text-[10px] font-semibold text-rose-200">
                Scaduto
            </span>
        )
    }

    if (status === 'expiring') {
        return (
            <span className="inline-flex rounded-full border border-amber-300/20 bg-amber-400/10 px-2 py-1 text-[10px] font-semibold text-amber-200">
                In scadenza
            </span>
        )
    }

    return null
}

function PaginationControls({
    currentPage,
    lastPage,
    onPageChange,
}: {
    currentPage: number
    lastPage: number
    onPageChange: (page: number) => void
}) {
    if (lastPage <= 1) {
        return null
    }

    return (
        <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-4">
            <p className="text-xs text-content-subtle">
                Pagina <span className="font-semibold text-content">{currentPage}</span>
                {' '}di{' '}
                <span className="font-semibold text-content">{lastPage}</span>
            </p>

            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => onPageChange(currentPage - 1)}
                    disabled={currentPage <= 1}
                    aria-label="Pagina precedente"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-content-muted transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                >
                    <ChevronLeft size={16} />
                </button>

                <button
                    type="button"
                    onClick={() => onPageChange(currentPage + 1)}
                    disabled={currentPage >= lastPage}
                    aria-label="Pagina successiva"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-content-muted transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                >
                    <ChevronRight size={16} />
                </button>
            </div>
        </div>
    )
}

function SummaryCard({
    title,
    value,
    description,
    icon: Icon,
    accent,
}: {
    title: string
    value: string | number
    description: string
    icon: LucideIcon
    accent: 'violet' | 'amber' | 'rose' | 'cyan' | 'emerald'
}) {
    const accents = {
        violet: 'border-violet-300/15 bg-violet-400/10 text-violet-200',
        amber: 'border-amber-300/15 bg-amber-400/10 text-amber-200',
        rose: 'border-rose-300/15 bg-rose-400/10 text-rose-200',
        cyan: 'border-cyan-300/15 bg-cyan-400/10 text-cyan-200',
        emerald: 'border-emerald-300/15 bg-emerald-400/10 text-emerald-200',
    }

    return (
        <div className="glass-panel rounded-2xl p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-xs font-medium text-content-muted">
                        {title}
                    </p>
                    <p className="mt-2 truncate text-2xl font-bold tabular-nums text-content">
                        {value}
                    </p>
                    <p className="mt-1 text-[11px] text-content-subtle">
                        {description}
                    </p>
                </div>

                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${accents[accent]}`}>
                    <Icon size={19} />
                </div>
            </div>
        </div>
    )
}

export function InventoryPage() {
    const [section, setSection] = useState<InventorySection>('items')

    const [summary, setSummary] = useState<InventorySummary | null>(null)
    const [categories, setCategories] = useState<InventoryCategory[]>([])
    const [itemsDirectory, setItemsDirectory] =
        useState<PaginatedInventoryResponse<InventoryItem> | null>(null)
    const [movementsDirectory, setMovementsDirectory] =
        useState<PaginatedInventoryResponse<StockMovement> | null>(null)

    const [search, setSearch] = useState('')
    const [categoryId, setCategoryId] = useState('')
    const [itemStatus, setItemStatus] = useState<InventoryStatus | 'all'>('active')
    const [stockStatus, setStockStatus] = useState<StockStatus>('all')
    const [expiry, setExpiry] = useState<ExpiryFilter>('all')
    const [movementType, setMovementType] =
        useState<StockMovementType | 'all'>('all')

    const [page, setPage] = useState(1)
    const [refreshKey, setRefreshKey] = useState(0)

    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)
    const [busyAction, setBusyAction] = useState<string | null>(null)

    const [showItemForm, setShowItemForm] = useState(false)
    const [editingItem, setEditingItem] = useState<InventoryItem | null>(null)

    const [showCategoryForm, setShowCategoryForm] = useState(false)
    const [editingCategory, setEditingCategory] =
        useState<InventoryCategory | null>(null)

    const [movementItem, setMovementItem] = useState<InventoryItem | null>(null)

    useEffect(() => {
        let cancelled = false

        async function loadData() {
            setLoading(true)
            setError(null)

            try {
                const [summaryResponse, categoryResponse] = await Promise.all([
                    getInventorySummary(),
                    getInventoryCategories(),
                ])

                if (cancelled) {
                    return
                }

                setSummary(summaryResponse.summary)
                setCategories(categoryResponse.categories)

                if (section === 'items') {
                    const filters: InventoryDirectoryFilters = {
                        page,
                        per_page: 15,
                        search: search.trim() || undefined,
                        category_id: categoryId
                            ? Number(categoryId)
                            : undefined,
                        status: itemStatus,
                        stock_status: stockStatus,
                        expiry,
                    }

                    const directory = await getInventoryItems(filters)

                    if (!cancelled) {
                        setItemsDirectory(directory)
                        setMovementsDirectory(null)
                    }
                } else if (section === 'movements') {
                    const filters: InventoryDirectoryFilters = {
                        page,
                        per_page: 15,
                        search: search.trim() || undefined,
                        type: movementType === 'all'
                            ? undefined
                            : movementType,
                    }

                    const directory = await getStockMovements(filters)

                    if (!cancelled) {
                        setMovementsDirectory(directory)
                        setItemsDirectory(null)
                    }
                } else {
                    setItemsDirectory(null)
                    setMovementsDirectory(null)
                }
            } catch (requestError: unknown) {
                if (!cancelled) {
                    setError(getErrorMessage(requestError))
                }
            } finally {
                if (!cancelled) {
                    setLoading(false)
                }
            }
        }

        void loadData()

        return () => {
            cancelled = true
        }
    }, [
        section,
        search,
        categoryId,
        itemStatus,
        stockStatus,
        expiry,
        movementType,
        page,
        refreshKey,
    ])

    function refreshData(message: string) {
        setSuccess(message)
        setError(null)
        setRefreshKey((current) => current + 1)
    }

    function changeSection(nextSection: InventorySection) {
        setSection(nextSection)
        setPage(1)
        setSearch('')
        setError(null)
        setSuccess(null)
    }

    async function handleItemStatusChange(item: InventoryItem) {
        const action = `item-${item.id}`

        setBusyAction(action)
        setError(null)
        setSuccess(null)

        try {
            await updateInventoryItemStatus(item.id, !item.is_active)

            refreshData(
                item.is_active
                    ? 'Prodotto disattivato correttamente.'
                    : 'Prodotto riattivato correttamente.',
            )
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setBusyAction(null)
        }
    }

    async function handleCategoryStatusChange(
        category: InventoryCategory,
    ) {
        const action = `category-${category.id}`

        setBusyAction(action)
        setError(null)
        setSuccess(null)

        try {
            await updateInventoryCategoryStatus(
                category.id,
                !category.is_active,
            )

            refreshData(
                category.is_active
                    ? 'Categoria disattivata correttamente.'
                    : 'Categoria riattivata correttamente.',
            )
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setBusyAction(null)
        }
    }

    const sections: {
        id: InventorySection
        label: string
        icon: LucideIcon
    }[] = [
        { id: 'items', label: 'Prodotti', icon: Package },
        { id: 'categories', label: 'Categorie', icon: FolderOpen },
        { id: 'movements', label: 'Movimenti', icon: ArrowDownUp },
    ]

    const items = itemsDirectory?.data ?? []
    const movements = movementsDirectory?.data ?? []

    return (
        <section className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <div className="flex items-center gap-2">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-300/20 bg-violet-400/10 text-violet-200">
                            <Warehouse size={20} />
                        </div>

                        <div>
                            <h1 className="text-2xl font-bold tracking-tight text-content">
                                Magazzino
                            </h1>
                            <p className="mt-1 text-xs text-content-subtle">
                                Gestione prodotti, disponibilità e movimenti dello studio.
                            </p>
                        </div>
                    </div>
                </div>

                {section === 'items' && (
                    <button
                        type="button"
                        onClick={() => {
                            setEditingItem(null)
                            setShowItemForm(true)
                        }}
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-violet-950/20 transition hover:brightness-110"
                    >
                        <Plus size={16} />
                        Nuovo prodotto
                    </button>
                )}

                {section === 'categories' && (
                    <button
                        type="button"
                        onClick={() => {
                            setEditingCategory(null)
                            setShowCategoryForm(true)
                        }}
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-violet-950/20 transition hover:brightness-110"
                    >
                        <Plus size={16} />
                        Nuova categoria
                    </button>
                )}
            </div>

            {/* Summary */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                <SummaryCard
                    title="Prodotti attivi"
                    value={summary?.total_items ?? '—'}
                    description="Articoli in catalogo"
                    icon={Package}
                    accent="violet"
                />

                <SummaryCard
                    title="Scorte basse"
                    value={summary?.low_stock_items ?? '—'}
                    description="Sotto la soglia minima"
                    icon={AlertCircle}
                    accent="amber"
                />

                <SummaryCard
                    title="Esauriti"
                    value={summary?.out_of_stock_items ?? '—'}
                    description="Prodotti senza disponibilità"
                    icon={ShieldAlert}
                    accent="rose"
                />

                <SummaryCard
                    title="In scadenza"
                    value={summary?.expiring_soon_items ?? '—'}
                    description="Entro i prossimi 30 giorni"
                    icon={CalendarClock}
                    accent="cyan"
                />

                <SummaryCard
                    title="Valore magazzino"
                    value={summary
                        ? formatCurrency(summary.inventory_value)
                        : '—'}
                    description="Valore stimato delle giacenze"
                    icon={Euro}
                    accent="emerald"
                />
            </div>

            {/* Alerts */}
            {summary && (
                (summary.expired_items > 0 || summary.low_stock_items > 0)
                && (
                    <div className="flex flex-col gap-2 rounded-xl border border-amber-300/15 bg-amber-400/[0.045] p-4 sm:flex-row sm:items-center">
                        <AlertCircle
                            size={18}
                            className="shrink-0 text-amber-200"
                        />
                        <div className="text-xs leading-5 text-amber-100/85">
                            {summary.low_stock_items > 0 && (
                                <span>
                                    Ci sono <strong>{summary.low_stock_items}</strong>
                                    {' '}prodotti con scorte basse.
                                </span>
                            )}
                            {summary.expired_items > 0 && (
                                <span>
                                    {' '}Sono presenti <strong>{summary.expired_items}</strong>
                                    {' '}prodotti scaduti.
                                </span>
                            )}
                            {' '}Controlla il catalogo per aggiornare le disponibilità.
                        </div>
                    </div>
                )
            )}

            {/* Feedback */}
            {success && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-300/20 bg-emerald-400/10 p-3">
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-200" />
                    <p className="text-sm text-emerald-100">{success}</p>
                </div>
            )}

            {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-300/20 bg-rose-400/10 p-3">
                    <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-200" />
                    <p className="text-sm text-rose-100">{error}</p>
                </div>
            )}

            {/* Sections */}
            <div className="glass-panel rounded-2xl p-2">
                <div className="flex flex-wrap gap-2">
                    {sections.map((entry) => {
                        const Icon = entry.icon
                        const active = section === entry.id

                        return (
                            <button
                                key={entry.id}
                                type="button"
                                onClick={() => changeSection(entry.id)}
                                className={`
                                    inline-flex min-h-10 items-center gap-2 rounded-xl
                                    border px-4 py-2 text-xs font-semibold transition
                                    ${active
                                        ? 'border-violet-300/25 bg-violet-400/15 text-violet-100 shadow-lg shadow-violet-950/10'
                                        : 'border-transparent text-content-muted hover:border-white/10 hover:bg-white/5 hover:text-content'
                                    }
                                `}
                            >
                                <Icon size={15} />
                                {entry.label}
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Filters */}
            {section !== 'categories' && (
                <div className="glass-panel space-y-3 rounded-2xl p-4">
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                        <label className="relative block lg:col-span-4">
                            <Search
                                size={16}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle"
                            />
                            <input
                                value={search}
                                onChange={(event) => {
                                    setSearch(event.target.value)
                                    setPage(1)
                                }}
                                placeholder={
                                    section === 'items'
                                        ? 'Cerca codice, prodotto o fornitore...'
                                        : 'Cerca prodotto o riferimento...'
                                }
                                className={`${inputClass} pl-9`}
                            />
                        </label>

                        {section === 'items' ? (
                            <>
                                <label className="lg:col-span-2">
                                    <select
                                        value={categoryId}
                                        onChange={(event) => {
                                            setCategoryId(event.target.value)
                                            setPage(1)
                                        }}
                                        className={inputClass}
                                    >
                                        <option value="">Tutte le categorie</option>
                                        {categories
                                            .filter((category) => category.is_active)
                                            .map((category) => (
                                                <option key={category.id} value={category.id}>
                                                    {category.name}
                                                </option>
                                            ))}
                                    </select>
                                </label>

                                <label className="lg:col-span-2">
                                    <select
                                        value={stockStatus}
                                        onChange={(event) => {
                                            setStockStatus(event.target.value as StockStatus)
                                            setPage(1)
                                        }}
                                        className={inputClass}
                                    >
                                        <option value="all">Tutte le scorte</option>
                                        <option value="in_stock">Disponibili</option>
                                        <option value="low_stock">Scorte basse</option>
                                        <option value="out_of_stock">Esauriti</option>
                                    </select>
                                </label>

                                <label className="lg:col-span-2">
                                    <select
                                        value={expiry}
                                        onChange={(event) => {
                                            setExpiry(event.target.value as ExpiryFilter)
                                            setPage(1)
                                        }}
                                        className={inputClass}
                                    >
                                        <option value="all">Tutte le scadenze</option>
                                        <option value="expired">Scaduti</option>
                                        <option value="expiring">In scadenza</option>
                                        <option value="no_expiry">Senza scadenza</option>
                                    </select>
                                </label>

                                <label className="lg:col-span-2">
                                    <select
                                        value={itemStatus}
                                        onChange={(event) => {
                                            setItemStatus(event.target.value as InventoryStatus | 'all')
                                            setPage(1)
                                        }}
                                        className={inputClass}
                                    >
                                        <option value="active">Attivi</option>
                                        <option value="inactive">Disattivati</option>
                                        <option value="all">Tutti gli stati</option>
                                    </select>
                                </label>
                            </>
                        ) : (
                            <label className="lg:col-span-3">
                                <select
                                    value={movementType}
                                    onChange={(event) => {
                                        setMovementType(event.target.value as StockMovementType | 'all')
                                        setPage(1)
                                    }}
                                    className={inputClass}
                                >
                                    <option value="all">Tutti i movimenti</option>
                                    {Object.entries(movementLabels).map(([value, label]) => (
                                        <option key={value} value={value}>
                                            {label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}

                        <div className="flex items-center justify-end lg:col-span-1">
                            <button
                                type="button"
                                onClick={() => setRefreshKey((current) => current + 1)}
                                disabled={loading}
                                title="Aggiorna dati"
                                aria-label="Aggiorna dati"
                                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 text-content-muted transition hover:bg-white/10 hover:text-content disabled:opacity-40"
                            >
                                <RefreshCw
                                    size={16}
                                    className={loading ? 'animate-spin' : ''}
                                />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Loading */}
            {loading && (
                <div className="glass-panel flex min-h-40 flex-col items-center justify-center rounded-2xl p-8 text-center">
                    <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />
                    <p className="mt-4 text-sm font-semibold text-content">
                        Caricamento dati
                    </p>
                    <p className="mt-1 text-xs text-content-subtle">
                        Stiamo recuperando le informazioni del magazzino.
                    </p>
                </div>
            )}

            {/* Products */}
            {!loading && section === 'items' && (
                <div className="glass-panel overflow-hidden rounded-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                        <div>
                            <p className="text-sm font-bold text-content">
                                Catalogo prodotti
                            </p>
                            <p className="mt-1 text-xs text-content-subtle">
                                {itemsDirectory?.total ?? 0} prodotti trovati
                            </p>
                        </div>
                        <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/15 bg-cyan-400/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-200">
                            <Package size={13} />
                            Inventario studio
                        </span>
                    </div>

                    {items.length === 0 ? (
                        <div className="px-5 py-14 text-center">
                            <Package
                                size={30}
                                className="mx-auto text-content-subtle"
                            />
                            <p className="mt-3 text-sm font-semibold text-content">
                                Nessun prodotto trovato
                            </p>
                            <p className="mt-1 text-xs text-content-subtle">
                                Registra un prodotto oppure modifica i filtri di ricerca.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[1050px] text-left">
                                <thead>
                                    <tr className="border-b border-white/10 text-[10px] uppercase tracking-wide text-content-subtle">
                                        <th className="px-5 py-3 font-semibold">Prodotto</th>
                                        <th className="px-4 py-3 font-semibold">Categoria</th>
                                        <th className="px-4 py-3 font-semibold">Disponibilità</th>
                                        <th className="px-4 py-3 font-semibold">Scorta minima</th>
                                        <th className="px-4 py-3 font-semibold">Costo unitario</th>
                                        <th className="px-4 py-3 font-semibold">Scadenza</th>
                                        <th className="px-5 py-3 text-right font-semibold">Azioni</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {items.map((item) => {
                                        const expirationStatus = getExpirationStatus(
                                            item.expiration_date,
                                        )

                                        return (
                                            <tr
                                                key={item.id}
                                                className="border-b border-white/[0.06] last:border-0 transition hover:bg-white/[0.025]"
                                            >
                                                <td className="px-5 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-300/15 bg-violet-400/10 text-violet-200">
                                                            <Package size={18} />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="truncate text-sm font-semibold text-content">
                                                                {item.name}
                                                            </p>
                                                            <p className="mt-1 text-[11px] text-content-subtle">
                                                                {item.code}
                                                                {' · '}
                                                                {item.unit}
                                                            </p>
                                                            {item.supplier_name && (
                                                                <p className="mt-1 text-[10px] text-content-subtle">
                                                                    {item.supplier_name}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>

                                                <td className="px-4 py-4 text-xs text-content-muted">
                                                    {item.category?.name || 'Senza categoria'}
                                                </td>

                                                <td className="px-4 py-4">
                                                    <p className="text-sm font-bold tabular-nums text-content">
                                                        {formatQuantity(item.current_stock)}
                                                        <span className="ml-1 text-[10px] font-medium text-content-muted">
                                                            {item.unit}
                                                        </span>
                                                    </p>
                                                    <div className="mt-1">
                                                        <StockStatusBadge item={item} />
                                                    </div>
                                                </td>

                                                <td className="px-4 py-4 text-xs tabular-nums text-content-muted">
                                                    {formatQuantity(item.minimum_stock)}
                                                    {' '}
                                                    {item.unit}
                                                </td>

                                                <td className="px-4 py-4 text-xs tabular-nums text-content">
                                                    {formatCurrency(item.unit_cost)}
                                                </td>

                                                <td className="px-4 py-4">
                                                    <p className={`text-xs ${
                                                        expirationStatus === 'expired'
                                                            ? 'text-rose-200'
                                                            : expirationStatus === 'expiring'
                                                                ? 'text-amber-200'
                                                                : 'text-content-muted'
                                                    }`}>
                                                        {formatDate(item.expiration_date)}
                                                    </p>
                                                    <div className="mt-1">
                                                        <ExpirationBadge
                                                            expirationDate={item.expiration_date}
                                                        />
                                                    </div>
                                                </td>

                                                <td className="px-5 py-4">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingItem(item)
                                                                setShowItemForm(true)
                                                            }}
                                                            aria-label={`Modifica ${item.name}`}
                                                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-content-muted transition hover:border-violet-300/20 hover:bg-violet-400/10 hover:text-violet-100"
                                                        >
                                                            <Pencil size={15} />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => setMovementItem(item)}
                                                            aria-label={`Registra movimento per ${item.name}`}
                                                            disabled={!item.is_active}
                                                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-content-muted transition hover:border-emerald-300/20 hover:bg-emerald-400/10 hover:text-emerald-100 disabled:cursor-not-allowed disabled:opacity-30"
                                                        >
                                                            <ArrowDownUp size={15} />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => void handleItemStatusChange(item)}
                                                            disabled={busyAction === `item-${item.id}`}
                                                            aria-label={item.is_active
                                                                ? `Disattiva ${item.name}`
                                                                : `Riattiva ${item.name}`}
                                                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-content-muted transition hover:bg-white/10 hover:text-content disabled:opacity-40"
                                                        >
                                                            <RefreshCw
                                                                size={15}
                                                                className={
                                                                    busyAction === `item-${item.id}`
                                                                        ? 'animate-spin'
                                                                        : ''
                                                                }
                                                            />
                                                        </button>
                                                    </div>
                                                    {!item.is_active && (
                                                        <p className="mt-1 text-right text-[10px] text-slate-300">
                                                            Disattivato
                                                        </p>
                                                    )}
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="p-5">
                        <PaginationControls
                            currentPage={itemsDirectory?.current_page ?? 1}
                            lastPage={itemsDirectory?.last_page ?? 1}
                            onPageChange={setPage}
                        />
                    </div>
                </div>
            )}

            {/* Categories */}
            {!loading && section === 'categories' && (
                <div className="glass-panel overflow-hidden rounded-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                        <div>
                            <p className="text-sm font-bold text-content">
                                Categorie prodotti
                            </p>
                            <p className="mt-1 text-xs text-content-subtle">
                                {categories.length} categorie registrate
                            </p>
                        </div>
                        <span className="inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-400/10 px-3 py-1.5 text-[11px] font-semibold text-violet-200">
                            <FolderOpen size={13} />
                            Organizzazione catalogo
                        </span>
                    </div>

                    {categories.length === 0 ? (
                        <div className="px-5 py-14 text-center">
                            <FolderOpen
                                size={30}
                                className="mx-auto text-content-subtle"
                            />
                            <p className="mt-3 text-sm font-semibold text-content">
                                Nessuna categoria registrata
                            </p>
                            <p className="mt-1 text-xs text-content-subtle">
                                Crea una categoria per organizzare i prodotti del magazzino.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[700px] text-left">
                                <thead>
                                    <tr className="border-b border-white/10 text-[10px] uppercase tracking-wide text-content-subtle">
                                        <th className="px-5 py-3 font-semibold">Categoria</th>
                                        <th className="px-4 py-3 font-semibold">Descrizione</th>
                                        <th className="px-4 py-3 font-semibold">Prodotti</th>
                                        <th className="px-4 py-3 font-semibold">Stato</th>
                                        <th className="px-5 py-3 text-right font-semibold">Azioni</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {categories.map((category) => (
                                        <tr
                                            key={category.id}
                                            className="border-b border-white/[0.06] last:border-0 transition hover:bg-white/[0.025]"
                                        >
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-300/15 bg-violet-400/10 text-violet-200">
                                                        <FolderOpen size={18} />
                                                    </div>
                                                    <p className="text-sm font-semibold text-content">
                                                        {category.name}
                                                    </p>
                                                </div>
                                            </td>

                                            <td className="px-4 py-4 text-xs text-content-muted">
                                                {category.description || '—'}
                                            </td>

                                            <td className="px-4 py-4">
                                                <p className="text-sm font-semibold tabular-nums text-content">
                                                    {category.active_items_count ?? 0}
                                                </p>
                                                <p className="text-[10px] text-content-subtle">
                                                    {category.items_count ?? 0} totali
                                                </p>
                                            </td>

                                            <td className="px-4 py-4">
                                                <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                                                    category.is_active
                                                        ? 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200'
                                                        : 'border-slate-300/20 bg-slate-400/10 text-slate-300'
                                                }`}>
                                                    {category.is_active ? 'Attiva' : 'Disattivata'}
                                                </span>
                                            </td>

                                            <td className="px-5 py-4">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingCategory(category)
                                                            setShowCategoryForm(true)
                                                        }}
                                                        aria-label={`Modifica ${category.name}`}
                                                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-content-muted transition hover:border-violet-300/20 hover:bg-violet-400/10 hover:text-violet-100"
                                                    >
                                                        <Pencil size={15} />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => void handleCategoryStatusChange(category)}
                                                        disabled={busyAction === `category-${category.id}`}
                                                        aria-label={category.is_active
                                                            ? `Disattiva ${category.name}`
                                                            : `Riattiva ${category.name}`}
                                                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-content-muted transition hover:bg-white/10 hover:text-content disabled:opacity-40"
                                                    >
                                                        <RefreshCw
                                                            size={15}
                                                            className={
                                                                busyAction === `category-${category.id}`
                                                                    ? 'animate-spin'
                                                                    : ''
                                                            }
                                                        />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* Movements */}
            {!loading && section === 'movements' && (
                <div className="glass-panel overflow-hidden rounded-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                        <div>
                            <p className="text-sm font-bold text-content">
                                Registro movimenti
                            </p>
                            <p className="mt-1 text-xs text-content-subtle">
                                {movementsDirectory?.total ?? 0} movimenti registrati
                            </p>
                        </div>
                        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/15 bg-emerald-400/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-200">
                            <ArrowDownUp size={13} />
                            Storico giacenze
                        </span>
                    </div>

                    {movements.length === 0 ? (
                        <div className="px-5 py-14 text-center">
                            <Clock3
                                size={30}
                                className="mx-auto text-content-subtle"
                            />
                            <p className="mt-3 text-sm font-semibold text-content">
                                Nessun movimento trovato
                            </p>
                            <p className="mt-1 text-xs text-content-subtle">
                                Registra un movimento dalla scheda di un prodotto.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[950px] text-left">
                                <thead>
                                    <tr className="border-b border-white/10 text-[10px] uppercase tracking-wide text-content-subtle">
                                        <th className="px-5 py-3 font-semibold">Data</th>
                                        <th className="px-4 py-3 font-semibold">Prodotto</th>
                                        <th className="px-4 py-3 font-semibold">Movimento</th>
                                        <th className="px-4 py-3 font-semibold">Quantità</th>
                                        <th className="px-4 py-3 font-semibold">Costo unitario</th>
                                        <th className="px-4 py-3 font-semibold">Riferimento</th>
                                        <th className="px-5 py-3 font-semibold">Registrato da</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {movements.map((movement) => {
                                        const positive = movementIsPositive(movement.type)

                                        return (
                                            <tr
                                                key={movement.id}
                                                className="border-b border-white/[0.06] last:border-0 transition hover:bg-white/[0.025]"
                                            >
                                                <td className="px-5 py-4 text-xs text-content-muted">
                                                    {formatDateTime(movement.occurred_at)}
                                                </td>

                                                <td className="px-4 py-4">
                                                    <p className="text-sm font-semibold text-content">
                                                        {movement.inventory_item?.name ?? 'Prodotto non disponibile'}
                                                    </p>
                                                    <p className="mt-1 text-[10px] text-content-subtle">
                                                        {movement.inventory_item?.code ?? '—'}
                                                    </p>
                                                </td>

                                                <td className="px-4 py-4">
                                                    <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-semibold ${movementStyles[movement.type]}`}>
                                                        {movementLabels[movement.type]}
                                                    </span>
                                                </td>

                                                <td className={`px-4 py-4 text-sm font-bold tabular-nums ${positive ? 'text-emerald-200' : 'text-amber-200'}`}>
                                                    {positive ? '+' : '−'}
                                                    {formatQuantity(movement.quantity)}
                                                    <span className="ml-1 text-[10px] font-medium text-content-muted">
                                                        {movement.inventory_item?.unit ?? ''}
                                                    </span>
                                                </td>

                                                <td className="px-4 py-4 text-xs tabular-nums text-content-muted">
                                                    {formatCurrency(movement.unit_cost)}
                                                </td>

                                                <td className="px-4 py-4 text-xs text-content-muted">
                                                    {movement.reference || '—'}
                                                    {movement.notes && (
                                                        <p className="mt-1 max-w-[220px] truncate text-[10px] text-content-subtle">
                                                            {movement.notes}
                                                        </p>
                                                    )}
                                                </td>

                                                <td className="px-5 py-4 text-xs text-content-muted">
                                                    {movement.creator?.name ?? 'Sistema'}
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="p-5">
                        <PaginationControls
                            currentPage={movementsDirectory?.current_page ?? 1}
                            lastPage={movementsDirectory?.last_page ?? 1}
                            onPageChange={setPage}
                        />
                    </div>
                </div>
            )}

            {/* Operational note */}
            {section === 'items' && (
                <div className="flex items-start gap-3 rounded-xl border border-cyan-300/15 bg-cyan-400/[0.045] p-4">
                    <CheckCircle2
                        size={17}
                        className="mt-0.5 shrink-0 text-cyan-200"
                    />
                    <p className="text-xs leading-5 text-content-muted">
                        Le giacenze vengono aggiornate attraverso movimenti registrati.
                        Per correggere una quantità, utilizza una rettifica positiva
                        o negativa: lo storico rimane consultabile.
                    </p>
                </div>
            )}

            {/* Forms */}
            {showItemForm && (
                <InventoryItemFormModal
                    key={editingItem?.id ?? 'new-item'}
                    item={editingItem}
                    categories={categories}
                    onClose={() => {
                        setShowItemForm(false)
                        setEditingItem(null)
                    }}
                    onSaved={() => {
                        setShowItemForm(false)
                        setEditingItem(null)
                        setPage(1)
                        refreshData(
                            editingItem
                                ? 'Prodotto aggiornato correttamente.'
                                : 'Prodotto registrato correttamente.',
                        )
                    }}
                />
            )}

            {showCategoryForm && (
                <InventoryCategoryFormModal
                    key={editingCategory?.id ?? 'new-category'}
                    category={editingCategory}
                    onClose={() => {
                        setShowCategoryForm(false)
                        setEditingCategory(null)
                    }}
                    onSaved={() => {
                        setShowCategoryForm(false)
                        setEditingCategory(null)
                        refreshData(
                            editingCategory
                                ? 'Categoria aggiornata correttamente.'
                                : 'Categoria creata correttamente.',
                        )
                    }}
                />
            )}

            {movementItem && (
                <StockMovementFormModal
                    item={movementItem}
                    onClose={() => setMovementItem(null)}
                    onSaved={() => {
                        setMovementItem(null)
                        setSection('items')
                        refreshData('Movimento registrato e giacenza aggiornata correttamente.')
                    }}
                />
            )}
        </section>
    )
}