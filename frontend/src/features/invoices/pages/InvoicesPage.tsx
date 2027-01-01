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
    getInvoice,
    getInvoices,
    issueInvoice,
    voidInvoice,
} from '../services/invoiceService'

import { InvoiceDetailsModal } from '../components/InvoiceDetailsModal'
import { InvoiceEditorModal } from '../components/InvoiceEditorModal'

import type {
    InvoiceDetail,
    InvoicePagination,
    InvoiceStatus,
    InvoiceStatusFilter,
    InvoiceSummary,
} from '../types/invoice'

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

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
            return 'La fattura richiesta non è più disponibile.'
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

function formatPrice(
    value: string | number,
    currency: string,
): string {
    return new Intl.NumberFormat('it-IT', {
        style: 'currency',
        currency: currency || 'EUR',
    }).format(Number(value))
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

function statusLabel(status: InvoiceStatus): string {
    const labels: Record<InvoiceStatus, string> = {
        draft: 'Bozza',
        issued: 'Emessa',
        partially_paid: 'Parzialmente pagata',
        paid: 'Pagata',
        overdue: 'Scaduta',
        void: 'Annullata',
    }

    return labels[status]
}

function statusVariant(
    status: InvoiceStatus,
): 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' {
    const variants = {
        draft: 'neutral',
        issued: 'info',
        partially_paid: 'warning',
        paid: 'success',
        overdue: 'danger',
        void: 'danger',
    } as const

    return variants[status]
}

export function InvoicesPage() {
    const [invoices, setInvoices] =
        useState<InvoicePagination | null>(null)

    const [loading, setLoading] = useState(true)
    const [actionLoading, setActionLoading] = useState(false)
    const [detailLoading, setDetailLoading] = useState(false)

    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)

    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')

    const [statusFilter, setStatusFilter] =
        useState<InvoiceStatusFilter>('all')

    const [page, setPage] = useState(1)
    const [refreshKey, setRefreshKey] = useState(0)

    const [selectedInvoice, setSelectedInvoice] =
        useState<InvoiceDetail | null>(null)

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
     * Load invoice directory.
     */
    useEffect(() => {
        let active = true

        async function loadInvoices() {
            setLoading(true)
            setError(null)

            try {
                const response = await getInvoices({
                    search: search || undefined,
                    status: statusFilter,
                    per_page: 12,
                    page,
                })

                if (active) {
                    setInvoices(response)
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

        void loadInvoices()

        return () => {
            active = false
        }
    }, [
        search,
        statusFilter,
        page,
        refreshKey,
    ])

    function refreshInvoices() {
        setRefreshKey((current) => current + 1)
    }

    function openCreateForm() {
        setError(null)
        setSuccess(null)
        setSelectedInvoice(null)
        setShowDetails(false)
        setShowEditor(true)
    }

    async function openInvoiceDetails(item: InvoiceSummary) {
        setError(null)
        setSuccess(null)
        setDetailLoading(true)

        try {
            const detail = await getInvoice(item.id)

            setSelectedInvoice(detail)
            setShowDetails(true)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setDetailLoading(false)
        }
    }

    function openEditForm() {
        if (
            !selectedInvoice
            || selectedInvoice.status !== 'draft'
        ) {
            return
        }

        setShowDetails(false)
        setShowEditor(true)
    }

    function handleInvoiceSaved(invoice: InvoiceDetail) {
        setShowEditor(false)
        setSelectedInvoice(invoice)
        setShowDetails(true)
        setError(null)

        setSuccess(
            `Fattura ${invoice.invoice_number} salvata correttamente.`,
        )

        refreshInvoices()
    }

    async function handleIssueInvoice() {
        if (!selectedInvoice || selectedInvoice.status !== 'draft') {
            return
        }

        setActionLoading(true)
        setError(null)
        setSuccess(null)

        try {
            const updated = await issueInvoice(selectedInvoice.id)

            setSelectedInvoice(updated)
            setSuccess(
                `Fattura ${updated.invoice_number} emessa correttamente.`,
            )

            refreshInvoices()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setActionLoading(false)
        }
    }

    async function handleVoidInvoice(reason: string) {
        if (!selectedInvoice) {
            return
        }

        setActionLoading(true)
        setError(null)
        setSuccess(null)

        try {
            const updated = await voidInvoice(
                selectedInvoice.id,
                { reason },
            )

            setSelectedInvoice(updated)
            setSuccess(
                `Fattura ${updated.invoice_number} annullata correttamente.`,
            )

            refreshInvoices()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setActionLoading(false)
        }
    }

    const currentInvoices = invoices?.data ?? []

    const draftCount = currentInvoices.filter(
        (invoice) => invoice.status === 'draft',
    ).length

    const issuedCount = currentInvoices.filter(
        (invoice) => invoice.status === 'issued',
    ).length

    const paidCount = currentInvoices.filter(
        (invoice) => invoice.status === 'paid',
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
                        Fatture
                    </h1>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
                        Gestisci le fatture dello studio, crea documenti
                        dimostrativi dai preventivi accettati e monitora
                        gli importi e gli stati di emissione.
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={refreshInvoices}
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
                        Nuova fattura
                    </Button>
                </div>
            </div>

            {/* Summary */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Card className="border border-violet-300/15 bg-gradient-to-br from-violet-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Fatture trovate
                        </p>

                        <FileText size={19} className="text-violet-300" />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {invoices?.total ?? '—'}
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
                        Fatture ancora modificabili
                    </p>
                </Card>

                <Card className="border border-blue-300/15 bg-gradient-to-br from-blue-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Emesse in pagina
                        </p>

                        <RefreshCw size={19} className="text-blue-300" />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {issuedCount}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Documenti già emessi
                    </p>
                </Card>

                <Card className="border border-emerald-300/15 bg-gradient-to-br from-emerald-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Pagate in pagina
                        </p>

                        <WalletCards size={19} className="text-emerald-300" />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {paidCount}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Stato gestito dal modulo Pagamenti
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
                        placeholder="Cerca per numero fattura, preventivo o paziente..."
                        className="glass-control min-h-11 w-full rounded-xl py-2 pl-10 pr-3 text-sm text-content outline-none"
                    />
                </label>

                <select
                    value={statusFilter}
                    onChange={(event) => {
                        setStatusFilter(
                            event.target.value as InvoiceStatusFilter,
                        )
                        setPage(1)
                    }}
                    className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                >
                    <option value="all">Tutti gli stati</option>
                    <option value="draft">Bozza</option>
                    <option value="issued">Emessa</option>
                    <option value="partially_paid">Parzialmente pagata</option>
                    <option value="paid">Pagata</option>
                    <option value="overdue">Scaduta</option>
                    <option value="void">Annullata</option>
                </select>
            </Card>

            {/* Invoice directory */}
            <Card className="overflow-hidden">
                <div className="flex flex-col gap-2 border-b border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div>
                        <h2 className="text-base font-bold text-content">
                            Elenco fatture
                        </h2>

                        <p className="mt-1 text-xs text-content-subtle">
                            Seleziona una fattura per visualizzarne il dettaglio.
                        </p>
                    </div>

                    <p className="text-xs text-content-muted">
                        {invoices?.from ?? 0}
                        {' – '}
                        {invoices?.to ?? 0}
                        {' di '}
                        {invoices?.total ?? 0}
                    </p>
                </div>

                {loading ? (
                    <div className="flex min-h-64 flex-col items-center justify-center">
                        <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />

                        <p className="mt-4 text-sm text-content-muted">
                            Caricamento fatture...
                        </p>
                    </div>
                ) : currentInvoices.length === 0 ? (
                    <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-300/20 bg-violet-300/10">
                            <FileText size={24} className="text-violet-200" />
                        </div>

                        <h3 className="mt-4 text-sm font-bold text-content">
                            Nessuna fattura trovata
                        </h3>

                        <p className="mt-2 max-w-md text-xs leading-5 text-content-muted">
                            Non ci sono fatture corrispondenti ai filtri selezionati.
                            Per crearne una nuova devi disporre di un preventivo accettato
                            non ancora fatturato.
                        </p>

                        <Button
                            type="button"
                            size="sm"
                            className="mt-5"
                            onClick={openCreateForm}
                        >
                            <Plus size={14} />
                            Crea fattura
                        </Button>
                    </div>
                ) : (
                    <>
                        {/* Desktop table */}
                        <div className="hidden overflow-x-auto md:block">
                            <table className="w-full min-w-[920px] text-left text-xs">
                                <thead className="bg-white/[0.035] text-content-muted">
                                    <tr>
                                        <th className="px-5 py-4 font-semibold">
                                            Numero
                                        </th>
                                        <th className="px-4 py-4 font-semibold">
                                            Paziente
                                        </th>
                                        <th className="px-4 py-4 font-semibold">
                                            Preventivo
                                        </th>
                                        <th className="px-4 py-4 font-semibold">
                                            Data fattura
                                        </th>
                                        <th className="px-4 py-4 font-semibold">
                                            Scadenza
                                        </th>
                                        <th className="px-4 py-4 text-right font-semibold">
                                            Totale
                                        </th>
                                        <th className="px-4 py-4 text-right font-semibold">
                                            Residuo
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
                                    {currentInvoices.map((invoice) => (
                                        <tr
                                            key={invoice.id}
                                            className="transition hover:bg-white/[0.025]"
                                        >
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-content">
                                                    {invoice.invoice_number}
                                                </p>

                                                <p className="mt-1 text-[10px] text-content-subtle">
                                                    {invoice.items_count} voci
                                                </p>
                                            </td>

                                            <td className="px-4 py-4">
                                                <p className="font-medium text-content">
                                                    {invoice.patient
                                                        ? `${invoice.patient.first_name} ${invoice.patient.last_name}`
                                                        : 'Paziente non disponibile'}
                                                </p>

                                                <p className="mt-1 text-[10px] text-content-subtle">
                                                    {invoice.patient?.patient_number ?? '—'}
                                                </p>
                                            </td>

                                            <td className="px-4 py-4 text-content-muted">
                                                {invoice.quote?.quote_number ?? '—'}
                                            </td>

                                            <td className="px-4 py-4 text-content-muted">
                                                {formatDate(invoice.issue_date)}
                                            </td>

                                            <td className="px-4 py-4 text-content-muted">
                                                {formatDate(invoice.due_date)}
                                            </td>

                                            <td className="px-4 py-4 text-right font-semibold text-content">
                                                {formatPrice(invoice.total, invoice.currency)}
                                            </td>

                                            <td className="px-4 py-4 text-right text-content-muted">
                                                {formatPrice(invoice.amount_due, invoice.currency)}
                                            </td>

                                            <td className="px-4 py-4">
                                                <Badge variant={statusVariant(invoice.status)}>
                                                    {statusLabel(invoice.status)}
                                                </Badge>
                                            </td>

                                            <td className="px-5 py-4 text-right">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => void openInvoiceDetails(invoice)}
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
                            {currentInvoices.map((invoice) => (
                                <div
                                    key={invoice.id}
                                    className="rounded-2xl border border-white/10 bg-white/[0.025] p-4"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="break-all text-sm font-bold text-content">
                                                {invoice.invoice_number}
                                            </p>

                                            <p className="mt-1 text-xs text-content-muted">
                                                {invoice.patient
                                                    ? `${invoice.patient.first_name} ${invoice.patient.last_name}`
                                                    : 'Paziente non disponibile'}
                                            </p>
                                        </div>

                                        <Badge variant={statusVariant(invoice.status)}>
                                            {statusLabel(invoice.status)}
                                        </Badge>
                                    </div>

                                    <div className="mt-4 grid grid-cols-2 gap-3">
                                        <div>
                                            <p className="text-[10px] text-content-subtle">
                                                Data fattura
                                            </p>

                                            <p className="mt-1 text-xs text-content-muted">
                                                {formatDate(invoice.issue_date)}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-[10px] text-content-subtle">
                                                Scadenza
                                            </p>

                                            <p className="mt-1 text-xs text-content-muted">
                                                {formatDate(invoice.due_date)}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-[10px] text-content-subtle">
                                                Totale
                                            </p>

                                            <p className="mt-1 text-sm font-bold text-content">
                                                {formatPrice(invoice.total, invoice.currency)}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-[10px] text-content-subtle">
                                                Residuo
                                            </p>

                                            <p className="mt-1 text-xs font-semibold text-content-muted">
                                                {formatPrice(invoice.amount_due, invoice.currency)}
                                            </p>
                                        </div>
                                    </div>

                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="secondary"
                                        fullWidth
                                        className="mt-4"
                                        onClick={() => void openInvoiceDetails(invoice)}
                                        disabled={detailLoading}
                                    >
                                        Apri fattura
                                    </Button>
                                </div>
                            ))}
                        </div>

                        {/* Pagination */}
                        <div className="flex flex-col gap-3 border-t border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs text-content-muted">
                                Pagina {invoices?.current_page ?? 1}
                                {' di '}
                                {invoices?.last_page ?? 1}
                            </p>

                            <div className="flex gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    disabled={!invoices || invoices.current_page <= 1}
                                    onClick={() => setPage(
                                        (current) => Math.max(1, current - 1),
                                    )}
                                >
                                    <ChevronLeft size={15} />
                                    Precedente
                                </Button>

                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    disabled={!invoices || invoices.current_page >= invoices.last_page}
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

            {showDetails && selectedInvoice && (
                <InvoiceDetailsModal
                    invoice={selectedInvoice}
                    busy={actionLoading}
                    error={error}
                    onClose={() => {
                        setShowDetails(false)
                        setError(null)
                    }}
                    onEdit={openEditForm}
                    onIssue={() => void handleIssueInvoice()}
                    onVoid={(reason) => void handleVoidInvoice(reason)}
                />
            )}

            {showEditor && (
                <InvoiceEditorModal
                    invoice={selectedInvoice}
                    onClose={() => setShowEditor(false)}
                    onSaved={handleInvoiceSaved}
                />
            )}
        </section>
    )
}