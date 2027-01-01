import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import {
    ChevronLeft,
    ChevronRight,
    FileText,
    Plus,
    RefreshCw,
    Search,
    WalletCards,
} from 'lucide-react'

import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'

import {
    getQuote,
    getQuotes,
    updateQuoteStatus,
} from '../services/quoteService'

import { QuoteDetailsModal } from '../components/QuoteDetailsModal'
import { QuoteEditorModal } from '../components/QuoteEditorModal'

import type {
    QuoteDetail,
    QuotePagination,
    QuoteStatus,
    QuoteStatusFilter,
    QuoteSummary,
} from '../types/quote'

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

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
            return 'Non disponi dei permessi necessari per questa operazione.'
        }

        if (status === 404) {
            return 'Il preventivo richiesto non è più disponibile.'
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

function formatDate(value: string | null): string {
    if (!value) {
        return '—'
    }

    const date = new Date(`${value}T00:00:00`)

    return Number.isNaN(date.getTime())
        ? value
        : new Intl.DateTimeFormat('it-IT').format(date)
}

function statusLabel(status: QuoteStatus): string {
    const labels: Record<QuoteStatus, string> = {
        draft: 'Bozza',
        sent: 'Inviato',
        accepted: 'Accettato',
        rejected: 'Rifiutato',
        expired: 'Scaduto',
        cancelled: 'Annullato',
    }

    return labels[status]
}

function statusVariant(
    status: QuoteStatus,
): 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' {
    const variants = {
        draft: 'neutral',
        sent: 'info',
        accepted: 'success',
        rejected: 'danger',
        expired: 'warning',
        cancelled: 'danger',
    } as const

    return variants[status]
}

export function QuotesPage() {
    const [quotes, setQuotes] = useState<QuotePagination | null>(null)

    const [loading, setLoading] = useState(true)
    const [actionLoading, setActionLoading] = useState(false)
    const [detailLoading, setDetailLoading] = useState(false)

    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)

    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')

    const [statusFilter, setStatusFilter] =
        useState<QuoteStatusFilter>('all')

    const [page, setPage] = useState(1)
    const [refreshKey, setRefreshKey] = useState(0)

    const [selectedQuote, setSelectedQuote] =
        useState<QuoteDetail | null>(null)

    const [showDetails, setShowDetails] = useState(false)
    const [showEditor, setShowEditor] = useState(false)

    /*
     * Debounced search.
     */
    useEffect(() => {
        const timeout = window.setTimeout(() => {
            setSearch(searchInput.trim())
            setPage(1)
        }, 350)

        return () => window.clearTimeout(timeout)
    }, [searchInput])

    /*
     * Load quote directory.
     */
    useEffect(() => {
        let active = true

        async function loadQuotes() {
            setLoading(true)
            setError(null)

            try {
                const response = await getQuotes({
                    search: search || undefined,
                    status: statusFilter,
                    per_page: 12,
                    page,
                })

                if (active) {
                    setQuotes(response)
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

        void loadQuotes()

        return () => {
            active = false
        }
    }, [
        search,
        statusFilter,
        page,
        refreshKey,
    ])

    function refreshQuotes() {
        setRefreshKey((current) => current + 1)
    }

    function openCreateForm() {
        setError(null)
        setSuccess(null)
        setSelectedQuote(null)
        setShowDetails(false)
        setShowEditor(true)
    }

    async function openQuoteDetails(item: QuoteSummary) {
        setError(null)
        setSuccess(null)
        setDetailLoading(true)

        try {
            const detail = await getQuote(item.id)

            setSelectedQuote(detail)
            setShowDetails(true)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setDetailLoading(false)
        }
    }

    function openEditForm() {
        if (!selectedQuote || selectedQuote.status !== 'draft') {
            return
        }

        setShowDetails(false)
        setShowEditor(true)
    }

    function handleQuoteSaved(quote: QuoteDetail) {
        setShowEditor(false)
        setSelectedQuote(quote)
        setShowDetails(true)

        setSuccess(
            quote.created_at
                ? `Preventivo ${quote.quote_number} salvato correttamente.`
                : 'Preventivo salvato correttamente.',
        )

        refreshQuotes()
    }

    async function handleStatusChange(
        status: Exclude<QuoteStatus, 'draft'>,
    ) {
        if (!selectedQuote) {
            return
        }

        setActionLoading(true)
        setError(null)
        setSuccess(null)

        try {
            const updated = await updateQuoteStatus(
                selectedQuote.id,
                { status },
            )

            setSelectedQuote(updated)
            setSuccess(
                `Stato del preventivo ${updated.quote_number} aggiornato: ${statusLabel(updated.status).toLowerCase()}.`,
            )

            refreshQuotes()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setActionLoading(false)
        }
    }

    const currentQuotes = quotes?.data ?? []

    const draftCount = currentQuotes.filter(
        (quote) => quote.status === 'draft',
    ).length

    const sentCount = currentQuotes.filter(
        (quote) => quote.status === 'sent',
    ).length

    const acceptedCount = currentQuotes.filter(
        (quote) => quote.status === 'accepted',
    ).length

    return (
        <section className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">
                        ClinicFlow / Amministrazione
                    </p>

                    <h1 className="mt-2 text-2xl font-bold tracking-tight text-content sm:text-3xl">
                        Preventivi
                    </h1>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
                        Crea e gestisci i preventivi dei pazienti, le prestazioni
                        proposte, gli importi e lo stato delle offerte.
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={refreshQuotes}
                        disabled={loading}
                    >
                        <RefreshCw
                            size={15}
                            className={loading ? 'animate-spin' : ''}
                        />
                        Aggiorna
                    </Button>

                    <Button
                        type="button"
                        size="sm"
                        onClick={openCreateForm}
                    >
                        <Plus size={15} />
                        Nuovo preventivo
                    </Button>
                </div>
            </div>

            {/* Summary */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Card className="border border-violet-300/15 bg-gradient-to-br from-violet-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Preventivi trovati
                        </p>
                        <FileText size={19} className="text-violet-300" />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {quotes?.total ?? '—'}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Con i filtri selezionati
                    </p>
                </Card>

                <Card className="border border-cyan-300/15 bg-gradient-to-br from-cyan-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Bozze in pagina
                        </p>
                        <FileText size={19} className="text-cyan-300" />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {draftCount}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Preventivi ancora modificabili
                    </p>
                </Card>

                <Card className="border border-blue-300/15 bg-gradient-to-br from-blue-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Inviati in pagina
                        </p>
                        <RefreshCw size={19} className="text-blue-300" />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {sentCount}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        In attesa di risposta
                    </p>
                </Card>

                <Card className="border border-emerald-300/15 bg-gradient-to-br from-emerald-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Accettati in pagina
                        </p>
                        <WalletCards size={19} className="text-emerald-300" />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {acceptedCount}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Preventivi approvati
                    </p>
                </Card>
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

            {/* Filters */}
            <Card className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_220px]">
                <label className="relative block">
                    <Search
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle"
                    />

                    <input
                        type="search"
                        value={searchInput}
                        onChange={(event) => setSearchInput(event.target.value)}
                        placeholder="Cerca per numero preventivo o paziente..."
                        className="glass-control min-h-11 w-full rounded-xl py-2 pl-10 pr-3 text-sm text-content outline-none"
                    />
                </label>

                <select
                    value={statusFilter}
                    onChange={(event) => {
                        setStatusFilter(event.target.value as QuoteStatusFilter)
                        setPage(1)
                    }}
                    className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                >
                    <option value="all">Tutti gli stati</option>
                    <option value="draft">Bozza</option>
                    <option value="sent">Inviato</option>
                    <option value="accepted">Accettato</option>
                    <option value="rejected">Rifiutato</option>
                    <option value="expired">Scaduto</option>
                    <option value="cancelled">Annullato</option>
                </select>
            </Card>

            {/* Quote directory */}
            <Card className="overflow-hidden">
                <div className="flex flex-col gap-2 border-b border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div>
                        <h2 className="text-base font-bold text-content">
                            Elenco preventivi
                        </h2>

                        <p className="mt-1 text-xs text-content-subtle">
                            Seleziona un preventivo per visualizzarne il dettaglio.
                        </p>
                    </div>

                    <p className="text-xs text-content-muted">
                        {quotes?.from ?? 0}
                        {' – '}
                        {quotes?.to ?? 0}
                        {' di '}
                        {quotes?.total ?? 0}
                    </p>
                </div>

                {loading ? (
                    <div className="flex min-h-64 flex-col items-center justify-center">
                        <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />

                        <p className="mt-4 text-sm text-content-muted">
                            Caricamento preventivi...
                        </p>
                    </div>
                ) : currentQuotes.length === 0 ? (
                    <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-300/20 bg-violet-300/10">
                            <FileText size={24} className="text-violet-200" />
                        </div>

                        <h3 className="mt-4 text-sm font-bold text-content">
                            Nessun preventivo trovato
                        </h3>

                        <p className="mt-2 max-w-md text-xs leading-5 text-content-muted">
                            Non ci sono preventivi corrispondenti ai filtri selezionati.
                            Puoi modificarli oppure crearne uno nuovo.
                        </p>

                        <Button
                            type="button"
                            size="sm"
                            className="mt-5"
                            onClick={openCreateForm}
                        >
                            <Plus size={14} />
                            Crea preventivo
                        </Button>
                    </div>
                ) : (
                    <>
                        {/* Desktop table */}
                        <div className="hidden overflow-x-auto md:block">
                            <table className="w-full min-w-[760px] text-left text-xs">
                                <thead className="bg-white/[0.035] text-content-muted">
                                    <tr>
                                        <th className="px-5 py-4 font-semibold">
                                            Numero
                                        </th>
                                        <th className="px-4 py-4 font-semibold">
                                            Paziente
                                        </th>
                                        <th className="px-4 py-4 font-semibold">
                                            Emissione
                                        </th>
                                        <th className="px-4 py-4 font-semibold">
                                            Validità
                                        </th>
                                        <th className="px-4 py-4 text-right font-semibold">
                                            Totale
                                        </th>
                                        <th className="px-4 py-4 font-semibold">
                                            Stato
                                        </th>
                                        <th className="px-5 py-4 text-right font-semibold">
                                            Dettaglio
                                        </th>
                                    </tr>
                                </thead>

                                <tbody className="divide-y divide-white/[0.07]">
                                    {currentQuotes.map((quote) => (
                                        <tr
                                            key={quote.id}
                                            className="transition hover:bg-white/[0.025]"
                                        >
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-content">
                                                    {quote.quote_number}
                                                </p>

                                                <p className="mt-1 text-[10px] text-content-subtle">
                                                    {quote.items_count} voci
                                                </p>
                                            </td>

                                            <td className="px-4 py-4">
                                                <p className="font-medium text-content">
                                                    {quote.patient
                                                        ? `${quote.patient.first_name} ${quote.patient.last_name}`
                                                        : 'Paziente non disponibile'}
                                                </p>

                                                <p className="mt-1 text-[10px] text-content-subtle">
                                                    {quote.patient?.patient_number ?? '—'}
                                                </p>
                                            </td>

                                            <td className="px-4 py-4 text-content-muted">
                                                {formatDate(quote.issue_date)}
                                            </td>

                                            <td className="px-4 py-4 text-content-muted">
                                                {formatDate(quote.valid_until)}
                                            </td>

                                            <td className="px-4 py-4 text-right font-semibold text-content">
                                                {formatPrice(quote.total)}
                                            </td>

                                            <td className="px-4 py-4">
                                                <Badge variant={statusVariant(quote.status)}>
                                                    {statusLabel(quote.status)}
                                                </Badge>
                                            </td>

                                            <td className="px-5 py-4 text-right">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => void openQuoteDetails(quote)}
                                                    disabled={detailLoading}
                                                >
                                                    Dettaglio
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile cards */}
                        <div className="space-y-3 p-3 md:hidden">
                            {currentQuotes.map((quote) => (
                                <div
                                    key={quote.id}
                                    className="rounded-2xl border border-white/10 bg-white/[0.025] p-4"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="break-all text-sm font-bold text-content">
                                                {quote.quote_number}
                                            </p>

                                            <p className="mt-1 text-xs text-content-muted">
                                                {quote.patient
                                                    ? `${quote.patient.first_name} ${quote.patient.last_name}`
                                                    : 'Paziente non disponibile'}
                                            </p>
                                        </div>

                                        <Badge variant={statusVariant(quote.status)}>
                                            {statusLabel(quote.status)}
                                        </Badge>
                                    </div>

                                    <div className="mt-4 grid grid-cols-2 gap-3">
                                        <div>
                                            <p className="text-[10px] text-content-subtle">
                                                Emissione
                                            </p>
                                            <p className="mt-1 text-xs text-content-muted">
                                                {formatDate(quote.issue_date)}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-[10px] text-content-subtle">
                                                Validità
                                            </p>
                                            <p className="mt-1 text-xs text-content-muted">
                                                {formatDate(quote.valid_until)}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-[10px] text-content-subtle">
                                                Totale
                                            </p>
                                            <p className="mt-1 text-sm font-bold text-content">
                                                {formatPrice(quote.total)}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-[10px] text-content-subtle">
                                                Voci
                                            </p>
                                            <p className="mt-1 text-xs text-content-muted">
                                                {quote.items_count}
                                            </p>
                                        </div>
                                    </div>

                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="secondary"
                                        fullWidth
                                        className="mt-4"
                                        onClick={() => void openQuoteDetails(quote)}
                                        disabled={detailLoading}
                                    >
                                        Apri preventivo
                                    </Button>
                                </div>
                            ))}
                        </div>

                        {/* Pagination */}
                        <div className="flex flex-col gap-3 border-t border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs text-content-muted">
                                Pagina {quotes?.current_page ?? 1}
                                {' di '}
                                {quotes?.last_page ?? 1}
                            </p>

                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    disabled={!quotes || quotes.current_page <= 1}
                                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                                >
                                    <ChevronLeft size={15} />
                                    Precedente
                                </Button>

                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    disabled={!quotes || quotes.current_page >= quotes.last_page}
                                    onClick={() => setPage((current) => current + 1)}
                                >
                                    Successiva
                                    <ChevronRight size={15} />
                                </Button>
                            </div>
                        </div>
                    </>
                )}
            </Card>

            {detailLoading && (
                <div className="fixed bottom-5 right-5 z-30 rounded-xl border border-white/10 bg-[#171b36] px-4 py-3 text-xs text-content-muted shadow-xl">
                    Caricamento dettaglio...
                </div>
            )}

            {showDetails && selectedQuote && (
                <QuoteDetailsModal
                    quote={selectedQuote}
                    busy={actionLoading}
                    onClose={() => setShowDetails(false)}
                    onEdit={openEditForm}
                    onStatusChange={(status) => void handleStatusChange(status)}
                />
            )}

            {showEditor && (
                <QuoteEditorModal
                    quote={selectedQuote}
                    onClose={() => setShowEditor(false)}
                    onSaved={handleQuoteSaved}
                />
            )}
        </section>
    )
}