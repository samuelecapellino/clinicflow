import { useEffect, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import {
    ChevronLeft,
    ChevronRight,
    Clock3,
    Euro,
    ListFilter,
    Pencil,
    Plus,
    RefreshCw,
    Save,
    Search,
    Stethoscope,
    Tags,
    X,
} from 'lucide-react'

import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'
import { Badge } from '../../../components/ui/badge'

import {
    createTreatment,
    createTreatmentCategory,
    getTreatmentCategories,
    getTreatments,
    setTreatmentActive,
    setTreatmentCategoryActive,
    updateTreatment,
    updateTreatmentCategory,
} from '../services/treatmentService'

import type {
    TreatmentCatalogItem,
    TreatmentCategory,
    TreatmentCategoryPayload,
    TreatmentFilters,
    TreatmentPagination,
    TreatmentPayload,
    TreatmentStatusFilter,
} from '../types/treatment'

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

type CatalogSection = 'catalog' | 'categories'

interface TreatmentFormState {
    code: string
    name: string
    category_id: string
    description: string
    duration_minutes: string
    price: string
}

interface CategoryFormState {
    name: string
    description: string
}

const initialTreatmentForm: TreatmentFormState = {
    code: '',
    name: '',
    category_id: '',
    description: '',
    duration_minutes: '30',
    price: '',
}

const initialCategoryForm: CategoryFormState = {
    name: '',
    description: '',
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

const currencyFormatter = new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
})

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        const status = error.response?.status

        const validationMessage = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()[0]

        if (status === 403) {
            return 'Non disponi dei permessi necessari per eseguire questa operazione.'
        }

        if (status === 404) {
            return 'La risorsa richiesta non è più disponibile.'
        }

        return (
            validationMessage
            ?? error.response?.data?.message
            ?? 'Non è stato possibile completare l’operazione.'
        )
    }

    return error instanceof Error
        ? error.message
        : 'Si è verificato un errore imprevisto.'
}

function formatPrice(value: string | number): string {
    return currencyFormatter.format(Number(value))
}

export function TreatmentsPage() {
    const [activeSection, setActiveSection] =
        useState<CatalogSection>('catalog')

    const [catalog, setCatalog] =
        useState<TreatmentPagination | null>(null)

    const [categories, setCategories] =
        useState<TreatmentCategory[]>([])

    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)

    const [refreshKey, setRefreshKey] = useState(0)

    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')

    const [statusFilter, setStatusFilter] =
        useState<TreatmentStatusFilter>('active')

    const [categoryFilter, setCategoryFilter] = useState('')
    const [page, setPage] = useState(1)

    const [showTreatmentForm, setShowTreatmentForm] = useState(false)
    const [editingTreatmentId, setEditingTreatmentId] =
        useState<number | null>(null)

    const [treatmentDraft, setTreatmentDraft] =
        useState<TreatmentFormState>(initialTreatmentForm)

    const [showCategoryForm, setShowCategoryForm] = useState(false)
    const [editingCategoryId, setEditingCategoryId] =
        useState<number | null>(null)

    const [categoryDraft, setCategoryDraft] =
        useState<CategoryFormState>(initialCategoryForm)

    const [savingResourceId, setSavingResourceId] =
        useState<number | null>(null)

    /*
     * Search debounce.
     */
    useEffect(() => {
        const timeout = window.setTimeout(() => {
            setSearch(searchInput.trim())
            setPage(1)
        }, 350)

        return () => window.clearTimeout(timeout)
    }, [searchInput])

    /*
     * Load catalog and categories.
     */
    useEffect(() => {
        let active = true

        async function loadCatalog() {
            setLoading(true)
            setError(null)

            try {
                const filters: TreatmentFilters = {
                    search: search || undefined,
                    category_id: categoryFilter
                        ? Number(categoryFilter)
                        : undefined,
                    status: statusFilter,
                    per_page: 12,
                    page,
                }

                const [catalogResponse, categoryResponse] =
                    await Promise.all([
                        getTreatments(filters),
                        getTreatmentCategories(),
                    ])

                if (active) {
                    setCatalog(catalogResponse)
                    setCategories(categoryResponse)
                }
            } catch (requestError: unknown) {
                if (active) {
                    setError(getErrorMessage(requestError))
                }
            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        void loadCatalog()

        return () => {
            active = false
        }
    }, [
        search,
        statusFilter,
        categoryFilter,
        page,
        refreshKey,
    ])

    function refreshCatalog() {
        setRefreshKey((current) => current + 1)
    }

    function resetTreatmentForm() {
        setTreatmentDraft(initialTreatmentForm)
        setEditingTreatmentId(null)
        setShowTreatmentForm(false)
    }

    function openCreateTreatment() {
        setError(null)
        setSuccess(null)
        setEditingTreatmentId(null)
        setTreatmentDraft(initialTreatmentForm)
        setShowTreatmentForm(true)
    }

    function openEditTreatment(item: TreatmentCatalogItem) {
        setError(null)
        setSuccess(null)

        setEditingTreatmentId(item.id)

        setTreatmentDraft({
            code: item.code,
            name: item.name,
            category_id: item.category_id
                ? String(item.category_id)
                : '',
            description: item.description ?? '',
            duration_minutes: String(item.duration_minutes),
            price: String(item.price),
        })

        setShowTreatmentForm(true)

        setActiveSection('catalog')
    }

    async function handleTreatmentSubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault()

        setSaving(true)
        setError(null)
        setSuccess(null)

        const payload: TreatmentPayload = {
            code: treatmentDraft.code.trim(),
            name: treatmentDraft.name.trim(),
            category_id: treatmentDraft.category_id
                ? Number(treatmentDraft.category_id)
                : null,
            description: treatmentDraft.description.trim() || null,
            duration_minutes: Number(treatmentDraft.duration_minutes),
            price: Number(treatmentDraft.price),
        }

        try {
            if (editingTreatmentId !== null) {
                await updateTreatment(editingTreatmentId, payload)

                setSuccess('Prestazione aggiornata correttamente.')
            } else {
                await createTreatment(payload)

                setSuccess('Prestazione creata correttamente.')
            }

            resetTreatmentForm()
            refreshCatalog()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSaving(false)
        }
    }

    async function handleTreatmentStatus(item: TreatmentCatalogItem) {
        setError(null)
        setSuccess(null)
        setSavingResourceId(item.id)

        try {
            await setTreatmentActive(item.id, !item.is_active)

            setSuccess(
                item.is_active
                    ? 'Prestazione disattivata correttamente.'
                    : 'Prestazione riattivata correttamente.',
            )

            refreshCatalog()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSavingResourceId(null)
        }
    }

    function resetCategoryForm() {
        setCategoryDraft(initialCategoryForm)
        setEditingCategoryId(null)
        setShowCategoryForm(false)
    }

    function openCreateCategory() {
        setError(null)
        setSuccess(null)
        setEditingCategoryId(null)
        setCategoryDraft(initialCategoryForm)
        setShowCategoryForm(true)
    }

    function openEditCategory(category: TreatmentCategory) {
        setError(null)
        setSuccess(null)

        setEditingCategoryId(category.id)

        setCategoryDraft({
            name: category.name,
            description: category.description ?? '',
        })

        setShowCategoryForm(true)
    }

    async function handleCategorySubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault()

        setSaving(true)
        setError(null)
        setSuccess(null)

        const payload: TreatmentCategoryPayload = {
            name: categoryDraft.name.trim(),
            description: categoryDraft.description.trim() || null,
        }

        try {
            if (editingCategoryId !== null) {
                await updateTreatmentCategory(
                    editingCategoryId,
                    payload,
                )

                setSuccess('Categoria aggiornata correttamente.')
            } else {
                await createTreatmentCategory(payload)

                setSuccess('Categoria creata correttamente.')
            }

            resetCategoryForm()
            refreshCatalog()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSaving(false)
        }
    }

    async function handleCategoryStatus(
        category: TreatmentCategory,
    ) {
        setError(null)
        setSuccess(null)
        setSavingResourceId(category.id)

        try {
            await setTreatmentCategoryActive(
                category.id,
                !category.is_active,
            )

            setSuccess(
                category.is_active
                    ? 'Categoria disattivata correttamente.'
                    : 'Categoria riattivata correttamente.',
            )

            refreshCatalog()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSavingResourceId(null)
        }
    }

    const activeCategories = categories.filter(
        (category) => category.is_active,
    )

    const treatments = catalog?.data ?? []

    return (
        <section className="space-y-6">

            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">
                        ClinicFlow / Gestione clinica
                    </p>

                    <h1 className="mt-2 text-2xl font-bold tracking-tight text-content sm:text-3xl">
                        Trattamenti
                    </h1>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
                        Gestisci il catalogo delle prestazioni odontoiatriche
                        e le categorie utilizzate dallo studio.
                    </p>
                </div>

                <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={refreshCatalog}
                    disabled={loading}
                >
                    <RefreshCw
                        size={15}
                        className={loading ? 'animate-spin' : ''}
                    />
                    Aggiorna
                </Button>
            </div>

            {/* Summary */}
            <div className="grid gap-3 sm:grid-cols-3">
                <Card className="border border-violet-300/15 bg-gradient-to-br from-violet-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Prestazioni visualizzate
                        </p>
                        <Stethoscope size={19} className="text-violet-300" />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {catalog?.total ?? '—'}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Risultati con i filtri selezionati
                    </p>
                </Card>

                <Card className="border border-cyan-300/15 bg-gradient-to-br from-cyan-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Categorie attive
                        </p>
                        <Tags size={19} className="text-cyan-300" />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {activeCategories.length}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Disponibili per le nuove prestazioni
                    </p>
                </Card>

                <Card className="border border-pink-300/15 bg-gradient-to-br from-pink-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Categorie totali
                        </p>
                        <ListFilter size={19} className="text-pink-300" />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {categories.length}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Incluse quelle disattivate
                    </p>
                </Card>
            </div>

            {/* Section navigation */}
            <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
                <button
                    type="button"
                    onClick={() => {
                        setActiveSection('catalog')
                        setError(null)
                        setSuccess(null)
                    }}
                    className={`
                        inline-flex min-h-10 items-center gap-2 rounded-xl border px-4 py-2
                        text-xs font-semibold transition
                        ${activeSection === 'catalog'
                            ? 'border-violet-300/30 bg-violet-400/15 text-violet-100'
                            : 'border-transparent text-content-muted hover:bg-white/5 hover:text-content'
                        }
                    `}
                >
                    <Stethoscope size={15} />
                    Catalogo prestazioni
                </button>

                <button
                    type="button"
                    onClick={() => {
                        setActiveSection('categories')
                        setError(null)
                        setSuccess(null)
                    }}
                    className={`
                        inline-flex min-h-10 items-center gap-2 rounded-xl border px-4 py-2
                        text-xs font-semibold transition
                        ${activeSection === 'categories'
                            ? 'border-cyan-300/30 bg-cyan-400/15 text-cyan-100'
                            : 'border-transparent text-content-muted hover:bg-white/5 hover:text-content'
                        }
                    `}
                >
                    <Tags size={15} />
                    Categorie
                </button>
            </div>

            {/* Feedback */}
            {error && (
                <div
                    role="alert"
                    className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-4 text-sm text-rose-200"
                >
                    {error}
                </div>
            )}

            {success && (
                <div
                    role="status"
                    className="rounded-xl border border-emerald-300/20 bg-emerald-400/10 p-4 text-sm text-emerald-200"
                >
                    {success}
                </div>
            )}

            {loading ? (
                <div className="flex min-h-60 flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.025]">
                    <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />

                    <p className="mt-4 text-sm text-content-muted">
                        Caricamento catalogo...
                    </p>
                </div>
            ) : (
                <>
                    {/* Catalog */}
                    {activeSection === 'catalog' && (
                        <div className="space-y-5">

                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <h2 className="text-base font-bold text-content">
                                        Catalogo prestazioni
                                    </h2>

                                    <p className="mt-1 text-xs text-content-subtle">
                                        Codice, categoria, durata e prezzo delle prestazioni.
                                    </p>
                                </div>

                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={openCreateTreatment}
                                >
                                    <Plus size={15} />
                                    Nuova prestazione
                                </Button>
                            </div>

                            {/* Treatment filters */}
                            <Card className="grid gap-3 p-4 md:grid-cols-3">
                                <label className="relative block">
                                    <Search
                                        size={16}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle"
                                    />

                                    <input
                                        value={searchInput}
                                        onChange={(event) => {
                                            setSearchInput(event.target.value)
                                        }}
                                        placeholder="Cerca codice o prestazione..."
                                        className={`${inputClass} pl-10`}
                                    />
                                </label>

                                <select
                                    className={inputClass}
                                    value={categoryFilter}
                                    onChange={(event) => {
                                        setCategoryFilter(event.target.value)
                                        setPage(1)
                                    }}
                                >
                                    <option value="">Tutte le categorie</option>

                                    {categories.map((category) => (
                                        <option
                                            key={category.id}
                                            value={category.id}
                                        >
                                            {category.name}
                                        </option>
                                    ))}
                                </select>

                                <select
                                    className={inputClass}
                                    value={statusFilter}
                                    onChange={(event) => {
                                        setStatusFilter(
                                            event.target.value as TreatmentStatusFilter,
                                        )
                                        setPage(1)
                                    }}
                                >
                                    <option value="active">Solo attive</option>
                                    <option value="inactive">Solo disattivate</option>
                                    <option value="all">Tutte</option>
                                </select>
                            </Card>

                            {/* Treatment form */}
                            {showTreatmentForm && (
                                <Card className="border border-violet-300/20 bg-violet-400/[0.045] p-5">
                                    <div className="mb-5 flex items-center justify-between gap-3">
                                        <div>
                                            <h3 className="text-sm font-bold text-content">
                                                {editingTreatmentId !== null
                                                    ? 'Modifica prestazione'
                                                    : 'Nuova prestazione'
                                                }
                                            </h3>

                                            <p className="mt-1 text-xs text-content-subtle">
                                                Inserisci i dati del catalogo.
                                            </p>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={resetTreatmentForm}
                                            aria-label="Chiudi form"
                                            className="rounded-lg p-2 text-content-muted hover:bg-white/10 hover:text-content"
                                        >
                                            <X size={17} />
                                        </button>
                                    </div>

                                    <form
                                        onSubmit={handleTreatmentSubmit}
                                        className="space-y-4"
                                    >
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <label className="space-y-1.5">
                                                <span className="text-xs font-medium text-content-muted">
                                                    Codice *
                                                </span>

                                                <input
                                                    required
                                                    maxLength={50}
                                                    value={treatmentDraft.code}
                                                    onChange={(event) => setTreatmentDraft({
                                                        ...treatmentDraft,
                                                        code: event.target.value,
                                                    })}
                                                    placeholder="Es. CONS-001"
                                                    className={inputClass}
                                                />
                                            </label>

                                            <label className="space-y-1.5">
                                                <span className="text-xs font-medium text-content-muted">
                                                    Nome prestazione *
                                                </span>

                                                <input
                                                    required
                                                    maxLength={150}
                                                    value={treatmentDraft.name}
                                                    onChange={(event) => setTreatmentDraft({
                                                        ...treatmentDraft,
                                                        name: event.target.value,
                                                    })}
                                                    placeholder="Es. Otturazione composita"
                                                    className={inputClass}
                                                />
                                            </label>

                                            <label className="space-y-1.5">
                                                <span className="text-xs font-medium text-content-muted">
                                                    Categoria
                                                </span>

                                                <select
                                                    className={inputClass}
                                                    value={treatmentDraft.category_id}
                                                    onChange={(event) => setTreatmentDraft({
                                                        ...treatmentDraft,
                                                        category_id: event.target.value,
                                                    })}
                                                >
                                                    <option value="">Senza categoria</option>

                                                    {activeCategories.map((category) => (
                                                        <option
                                                            key={category.id}
                                                            value={category.id}
                                                        >
                                                            {category.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>

                                            <label className="space-y-1.5">
                                                <span className="text-xs font-medium text-content-muted">
                                                    Durata prevista (minuti) *
                                                </span>

                                                <input
                                                    required
                                                    type="number"
                                                    min="1"
                                                    max="65535"
                                                    value={treatmentDraft.duration_minutes}
                                                    onChange={(event) => setTreatmentDraft({
                                                        ...treatmentDraft,
                                                        duration_minutes: event.target.value,
                                                    })}
                                                    className={inputClass}
                                                />
                                            </label>

                                            <label className="space-y-1.5 sm:col-span-2">
                                                <span className="text-xs font-medium text-content-muted">
                                                    Prezzo (€) *
                                                </span>

                                                <input
                                                    required
                                                    type="number"
                                                    min="0"
                                                    max="99999999.99"
                                                    step="0.01"
                                                    value={treatmentDraft.price}
                                                    onChange={(event) => setTreatmentDraft({
                                                        ...treatmentDraft,
                                                        price: event.target.value,
                                                    })}
                                                    placeholder="0,00"
                                                    className={inputClass}
                                                />
                                            </label>
                                        </div>

                                        <label className="block space-y-1.5">
                                            <span className="text-xs font-medium text-content-muted">
                                                Descrizione
                                            </span>

                                            <textarea
                                                rows={3}
                                                maxLength={10000}
                                                value={treatmentDraft.description}
                                                onChange={(event) => setTreatmentDraft({
                                                    ...treatmentDraft,
                                                    description: event.target.value,
                                                })}
                                                placeholder="Descrizione della prestazione..."
                                                className={`${inputClass} min-h-24 resize-y`}
                                            />
                                        </label>

                                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                onClick={resetTreatmentForm}
                                                disabled={saving}
                                            >
                                                Annulla
                                            </Button>

                                            <Button
                                                type="submit"
                                                size="sm"
                                                disabled={saving}
                                            >
                                                <Save size={14} />
                                                {saving
                                                    ? 'Salvataggio...'
                                                    : 'Salva prestazione'
                                                }
                                            </Button>
                                        </div>
                                    </form>
                                </Card>
                            )}

                            {/* Treatment list */}
                            {treatments.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-outline p-9 text-center">
                                    <Stethoscope
                                        size={29}
                                        className="mx-auto text-content-subtle"
                                    />

                                    <p className="mt-3 text-sm font-semibold text-content">
                                        Nessuna prestazione trovata
                                    </p>

                                    <p className="mt-1 text-xs text-content-subtle">
                                        Modifica i filtri oppure aggiungi una nuova prestazione.
                                    </p>
                                </div>
                            ) : (
                                <div className="grid gap-3 xl:grid-cols-2">
                                    {treatments.map((item) => (
                                        <Card
                                            key={item.id}
                                            className="p-4 transition hover:border-violet-300/20"
                                        >
                                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <h3 className="text-sm font-bold text-content">
                                                            {item.name}
                                                        </h3>

                                                        <Badge
                                                            variant={item.is_active ? 'success' : 'neutral'}
                                                        >
                                                            {item.is_active ? 'Attiva' : 'Disattivata'}
                                                        </Badge>
                                                    </div>

                                                    <p className="mt-1 text-[11px] text-content-subtle">
                                                        Codice: {item.code}
                                                    </p>

                                                    {item.category_name && (
                                                        <p className="mt-2 text-xs font-medium text-violet-200">
                                                            {item.category_name}
                                                        </p>
                                                    )}
                                                </div>

                                                <p className="shrink-0 text-lg font-bold text-cyan-200">
                                                    {formatPrice(item.price)}
                                                </p>
                                            </div>

                                            {item.description && (
                                                <p className="mt-3 text-xs leading-5 text-content-muted">
                                                    {item.description}
                                                </p>
                                            )}

                                            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3">
                                                <div className="flex items-center gap-2">
                                                    <Clock3
                                                        size={15}
                                                        className="text-violet-300"
                                                    />

                                                    <div>
                                                        <p className="text-[10px] text-content-subtle">
                                                            Durata
                                                        </p>

                                                        <p className="text-sm font-semibold text-content">
                                                            {item.duration_minutes} min
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-2">
                                                    <Euro
                                                        size={15}
                                                        className="text-cyan-300"
                                                    />

                                                    <div>
                                                        <p className="text-[10px] text-content-subtle">
                                                            Prezzo
                                                        </p>

                                                        <p className="text-sm font-semibold text-content">
                                                            {formatPrice(item.price)}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-white/10 pt-3">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => openEditTreatment(item)}
                                                >
                                                    <Pencil size={13} />
                                                    Modifica
                                                </Button>

                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant={item.is_active ? 'danger' : 'secondary'}
                                                    disabled={savingResourceId === item.id}
                                                    onClick={() => void handleTreatmentStatus(item)}
                                                >
                                                    {savingResourceId === item.id
                                                        ? 'Attendere...'
                                                        : item.is_active
                                                            ? 'Disattiva'
                                                            : 'Riattiva'
                                                    }
                                                </Button>
                                            </div>
                                        </Card>
                                    ))}
                                </div>
                            )}

                            {/* Pagination */}
                            {catalog && catalog.last_page > 1 && (
                                <div className="flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
                                    <p className="text-xs text-content-subtle">
                                        Pagina {catalog.current_page} di {catalog.last_page}
                                        {' · '}
                                        {catalog.total} prestazioni
                                    </p>

                                    <div className="flex gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            disabled={page <= 1}
                                            onClick={() => setPage((current) => current - 1)}
                                        >
                                            <ChevronLeft size={15} />
                                            Precedente
                                        </Button>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            disabled={page >= catalog.last_page}
                                            onClick={() => setPage((current) => current + 1)}
                                        >
                                            Successiva
                                            <ChevronRight size={15} />
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Categories */}
                    {activeSection === 'categories' && (
                        <div className="space-y-5">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <h2 className="text-base font-bold text-content">
                                        Categorie prestazioni
                                    </h2>

                                    <p className="mt-1 text-xs text-content-subtle">
                                        Organizza il catalogo per tipologia odontoiatrica.
                                    </p>
                                </div>

                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={openCreateCategory}
                                >
                                    <Plus size={15} />
                                    Nuova categoria
                                </Button>
                            </div>

                            {/* Category form */}
                            {showCategoryForm && (
                                <Card className="border border-cyan-300/20 bg-cyan-400/[0.035] p-5">
                                    <div className="mb-5 flex items-center justify-between gap-3">
                                        <h3 className="text-sm font-bold text-content">
                                            {editingCategoryId !== null
                                                ? 'Modifica categoria'
                                                : 'Nuova categoria'
                                            }
                                        </h3>

                                        <button
                                            type="button"
                                            onClick={resetCategoryForm}
                                            aria-label="Chiudi form"
                                            className="rounded-lg p-2 text-content-muted hover:bg-white/10 hover:text-content"
                                        >
                                            <X size={17} />
                                        </button>
                                    </div>

                                    <form
                                        onSubmit={handleCategorySubmit}
                                        className="space-y-4"
                                    >
                                        <label className="block space-y-1.5">
                                            <span className="text-xs font-medium text-content-muted">
                                                Nome categoria *
                                            </span>

                                            <input
                                                required
                                                maxLength={100}
                                                value={categoryDraft.name}
                                                onChange={(event) => setCategoryDraft({
                                                    ...categoryDraft,
                                                    name: event.target.value,
                                                })}
                                                placeholder="Es. Conservativa"
                                                className={inputClass}
                                            />
                                        </label>

                                        <label className="block space-y-1.5">
                                            <span className="text-xs font-medium text-content-muted">
                                                Descrizione
                                            </span>

                                            <textarea
                                                rows={3}
                                                maxLength={2000}
                                                value={categoryDraft.description}
                                                onChange={(event) => setCategoryDraft({
                                                    ...categoryDraft,
                                                    description: event.target.value,
                                                })}
                                                placeholder="Descrizione della categoria..."
                                                className={`${inputClass} min-h-24 resize-y`}
                                            />
                                        </label>

                                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                onClick={resetCategoryForm}
                                                disabled={saving}
                                            >
                                                Annulla
                                            </Button>

                                            <Button
                                                type="submit"
                                                size="sm"
                                                disabled={saving}
                                            >
                                                <Save size={14} />
                                                {saving
                                                    ? 'Salvataggio...'
                                                    : 'Salva categoria'
                                                }
                                            </Button>
                                        </div>
                                    </form>
                                </Card>
                            )}

                            {/* Category list */}
                            {categories.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-outline p-9 text-center">
                                    <Tags
                                        size={29}
                                        className="mx-auto text-content-subtle"
                                    />

                                    <p className="mt-3 text-sm font-semibold text-content">
                                        Nessuna categoria disponibile
                                    </p>

                                    <p className="mt-1 text-xs text-content-subtle">
                                        Crea la prima categoria per organizzare le prestazioni.
                                    </p>
                                </div>
                            ) : (
                                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                                    {categories.map((category) => (
                                        <Card
                                            key={category.id}
                                            className="p-4"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex min-w-0 items-center gap-3">
                                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-400/10 text-cyan-200">
                                                        <Tags size={18} />
                                                    </div>

                                                    <div className="min-w-0">
                                                        <h3 className="truncate text-sm font-bold text-content">
                                                            {category.name}
                                                        </h3>

                                                        <p className="mt-1 text-[10px] text-content-subtle">
                                                            {category.slug}
                                                        </p>
                                                    </div>
                                                </div>

                                                <Badge
                                                    variant={category.is_active ? 'success' : 'neutral'}
                                                >
                                                    {category.is_active ? 'Attiva' : 'Inattiva'}
                                                </Badge>
                                            </div>

                                            {category.description && (
                                                <p className="mt-3 text-xs leading-5 text-content-muted">
                                                    {category.description}
                                                </p>
                                            )}

                                            <div className="mt-4 border-t border-white/10 pt-3">
                                                <p className="text-xs text-content-muted">
                                                    Prestazioni associate:{' '}
                                                    <strong className="text-content">
                                                        {category.treatments_count}
                                                    </strong>
                                                </p>

                                                <div className="mt-3 flex flex-wrap justify-end gap-2">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        onClick={() => openEditCategory(category)}
                                                    >
                                                        <Pencil size={13} />
                                                        Modifica
                                                    </Button>

                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant={category.is_active ? 'danger' : 'secondary'}
                                                        disabled={savingResourceId === category.id}
                                                        onClick={() => void handleCategoryStatus(category)}
                                                    >
                                                        {savingResourceId === category.id
                                                            ? 'Attendere...'
                                                            : category.is_active
                                                                ? 'Disattiva'
                                                                : 'Riattiva'
                                                        }
                                                    </Button>
                                                </div>
                                            </div>
                                        </Card>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}
        </section>
    )
}