import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import {
    ChevronLeft,
    ChevronRight,
    Clock3,
    CreditCard,
    Plus,
    RefreshCw,
    RotateCcw,
    Search,
    WalletCards,
} from 'lucide-react'

import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'

import {
    createPaymentRefund,
    getPayment,
    getPayments,
    updatePaymentRefundStatus,
    updatePaymentStatus,
} from '../services/paymentService'

import { PaymentEditorModal } from '../components/PaymentEditorModal'
import { PaymentDetailsModal } from '../components/PaymentDetailsModal'

import type {
    PaymentDetail,
    PaymentFilters,
    PaymentMethod,
    PaymentMethodFilter,
    PaymentPagination,
    PaymentRefundPayload,
    PaymentStatus,
    PaymentStatusFilter,
    PaymentSummary,
} from '../types/payment'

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
            return 'Il pagamento richiesto non è più disponibile.'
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

function formatDateTime(value: string | null): string {
    if (!value) {
        return '—'
    }

    const date = new Date(value)

    return Number.isNaN(date.getTime())
        ? value
        : new Intl.DateTimeFormat('it-IT', {
            dateStyle: 'medium',
            timeStyle: 'short',
        }).format(date)
}

function getPatientName(payment: PaymentSummary): string {
    const patient = payment.invoice?.patient

    return patient
        ? `${patient.first_name} ${patient.last_name}`
        : 'Paziente non disponibile'
}

function statusLabel(status: PaymentStatus): string {
    const labels: Record<PaymentStatus, string> = {
        pending: 'In attesa',
        completed: 'Completato',
        failed: 'Fallito',
        partially_refunded: 'Parzialmente rimborsato',
        refunded: 'Rimborsato',
    }

    return labels[status]
}

function statusVariant(
    status: PaymentStatus,
): 'neutral' | 'success' | 'warning' | 'danger' | 'info' {
    const variants = {
        pending: 'warning',
        completed: 'success',
        failed: 'danger',
        partially_refunded: 'warning',
        refunded: 'info',
    } as const

    return variants[status]
}

function methodLabel(method: PaymentMethod): string {
    const labels: Record<PaymentMethod, string> = {
        cash: 'Contanti',
        card: 'Carta',
        bank_transfer: 'Bonifico',
        online: 'Online',
        other: 'Altro',
    }

    return labels[method]
}

export function PaymentsPage() {
    const [payments, setPayments] =
        useState<PaymentPagination | null>(null)

    const [loading, setLoading] = useState(true)
    const [actionLoading, setActionLoading] = useState(false)
    const [detailLoading, setDetailLoading] = useState(false)

    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)
    const [modalError, setModalError] = useState<string | null>(null)

    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')

    const [statusFilter, setStatusFilter] =
        useState<PaymentStatusFilter>('all')

    const [methodFilter, setMethodFilter] =
        useState<PaymentMethodFilter>('all')

    const [fromDate, setFromDate] = useState('')
    const [toDate, setToDate] = useState('')

    const [page, setPage] = useState(1)
    const [refreshKey, setRefreshKey] = useState(0)

    const [selectedPayment, setSelectedPayment] =
        useState<PaymentDetail | null>(null)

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
     * Load payment directory.
     */
    useEffect(() => {
        let active = true

        async function loadPayments() {
            setLoading(true)
            setError(null)

            const filters: PaymentFilters = {
                search: search || undefined,
                status: statusFilter,
                method: methodFilter,
                from_date: fromDate || undefined,
                to_date: toDate || undefined,
                per_page: 12,
                page,
            }

            try {
                const response = await getPayments(filters)

                if (active) {
                    setPayments(response)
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

        void loadPayments()

        return () => {
            active = false
        }
    }, [
        search,
        statusFilter,
        methodFilter,
        fromDate,
        toDate,
        page,
        refreshKey,
    ])

    function refreshPayments() {
        setRefreshKey((current) => current + 1)
    }

    function openCreateForm() {
        setError(null)
        setSuccess(null)
        setModalError(null)
        setSelectedPayment(null)
        setShowDetails(false)
        setShowEditor(true)
    }

    async function openPaymentDetails(item: PaymentSummary) {
        setError(null)
        setSuccess(null)
        setModalError(null)
        setDetailLoading(true)

        try {
            const detail = await getPayment(item.id)

            setSelectedPayment(detail)
            setShowDetails(true)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setDetailLoading(false)
        }
    }

    function closeDetails() {
        if (actionLoading) {
            return
        }

        setShowDetails(false)
        setSelectedPayment(null)
        setModalError(null)
    }

    function handlePaymentSaved(payment: PaymentDetail) {
        setShowEditor(false)
        setSelectedPayment(payment)
        setShowDetails(true)
        setModalError(null)
        setError(null)

        setSuccess(
            `Pagamento #${payment.id} registrato correttamente.`,
        )

        refreshPayments()
    }

    async function handleUpdatePaymentStatus(
        status: 'completed' | 'failed',
    ): Promise<boolean> {
        if (!selectedPayment) {
            return false
        }

        const confirmation = status === 'completed'
            ? 'Confermi il completamento di questo pagamento?'
            : 'Confermi che questo pagamento è fallito? L’importo prenotato tornerà disponibile.'

        if (!window.confirm(confirmation)) {
            return false
        }

        setActionLoading(true)
        setModalError(null)
        setError(null)

        try {
            const updated = await updatePaymentStatus(
                selectedPayment.id,
                { status },
            )

            setSelectedPayment(updated)

            setSuccess(
                status === 'completed'
                    ? `Pagamento #${updated.id} completato correttamente.`
                    : `Pagamento #${updated.id} contrassegnato come fallito.`,
            )

            refreshPayments()

            return true
        } catch (requestError: unknown) {
            setModalError(getErrorMessage(requestError))
            return false
        } finally {
            setActionLoading(false)
        }
    }

    async function handleCreateRefund(
        payload: PaymentRefundPayload,
    ): Promise<boolean> {
        if (!selectedPayment) {
            return false
        }

        setActionLoading(true)
        setModalError(null)
        setError(null)

        try {
            const updated = await createPaymentRefund(
                selectedPayment.id,
                payload,
            )

            setSelectedPayment(updated)

            setSuccess(
                `Rimborso registrato correttamente per il pagamento #${updated.id}.`,
            )

            refreshPayments()

            return true
        } catch (requestError: unknown) {
            setModalError(getErrorMessage(requestError))
            return false
        } finally {
            setActionLoading(false)
        }
    }

    async function handleUpdateRefundStatus(
        refundId: number,
        status: 'completed' | 'failed',
    ): Promise<boolean> {
        if (!selectedPayment) {
            return false
        }

        const confirmation = status === 'completed'
            ? 'Confermi il completamento di questo rimborso? Il saldo della fattura verrà aggiornato.'
            : 'Confermi che questo rimborso è fallito? L’importo tornerà disponibile per altri rimborsi.'

        if (!window.confirm(confirmation)) {
            return false
        }

        setActionLoading(true)
        setModalError(null)
        setError(null)

        try {
            const updated = await updatePaymentRefundStatus(
                selectedPayment.id,
                refundId,
                { status },
            )

            setSelectedPayment(updated)

            setSuccess(
                status === 'completed'
                    ? 'Rimborso completato correttamente.'
                    : 'Rimborso contrassegnato come fallito.',
            )

            refreshPayments()

            return true
        } catch (requestError: unknown) {
            setModalError(getErrorMessage(requestError))
            return false
        } finally {
            setActionLoading(false)
        }
    }

    function resetFilters() {
        setSearchInput('')
        setSearch('')
        setStatusFilter('all')
        setMethodFilter('all')
        setFromDate('')
        setToDate('')
        setPage(1)
    }

    const currentPayments = payments?.data ?? []

    const pendingCount = currentPayments.filter(
        (payment) => payment.status === 'pending',
    ).length


    const netCollected = currentPayments.reduce(
        (total, payment) => total + Number(payment.amount_net),
        0,
    )

    const refundedTotal = currentPayments.reduce(
        (total, payment) => total + Number(payment.amount_refunded),
        0,
    )

    return (
        <section className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">
                        ClinicFlow / Amministrazione
                    </p>

                    <h1 className="mt-2 text-2xl font-bold tracking-tight text-content sm:text-3xl">
                        Pagamenti
                    </h1>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
                        Gestisci gli incassi dello studio, monitora i pagamenti
                        in sospeso e registra eventuali rimborsi.
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={refreshPayments}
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
                        Registra pagamento
                    </Button>
                </div>
            </div>

            {/* Summary */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Card className="border border-violet-300/15 bg-gradient-to-br from-violet-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Operazioni trovate
                        </p>

                        <CreditCard
                            size={19}
                            className="text-violet-300"
                        />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {payments?.total ?? '—'}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Con i filtri selezionati
                    </p>
                </Card>

                <Card className="border border-cyan-300/15 bg-gradient-to-br from-cyan-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Pagamenti in attesa
                        </p>

                        <Clock3
                            size={19}
                            className="text-cyan-300"
                        />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {pendingCount}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Operazioni in questa pagina
                    </p>
                </Card>

                <Card className="border border-emerald-300/15 bg-gradient-to-br from-emerald-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Incassato netto
                        </p>

                        <WalletCards
                            size={19}
                            className="text-emerald-300"
                        />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {formatPrice(netCollected, 'EUR')}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Pagamenti della pagina corrente
                    </p>
                </Card>

                <Card className="border border-rose-300/15 bg-gradient-to-br from-rose-400/10 to-transparent p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-content-muted">
                            Rimborsato
                        </p>

                        <RotateCcw
                            size={19}
                            className="text-rose-300"
                        />
                    </div>

                    <p className="mt-3 text-2xl font-bold text-content">
                        {formatPrice(refundedTotal, 'EUR')}
                    </p>

                    <p className="mt-1 text-[11px] text-content-subtle">
                        Rimborsi completati in questa pagina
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
            <Card className="space-y-3 p-4">
                <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_190px_190px]">
                    <label className="relative block">
                        <Search
                            size={16}
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle"
                        />

                        <input
                            type="search"
                            value={searchInput}
                            onChange={(event) => setSearchInput(event.target.value)}
                            placeholder="Cerca per fattura, riferimento o paziente..."
                            className="glass-control min-h-11 w-full rounded-xl py-2 pl-10 pr-3 text-sm text-content outline-none"
                        />
                    </label>

                    <select
                        value={statusFilter}
                        onChange={(event) => {
                            setStatusFilter(
                                event.target.value as PaymentStatusFilter,
                            )
                            setPage(1)
                        }}
                        className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                    >
                        <option value="all">Tutti gli stati</option>
                        <option value="pending">In attesa</option>
                        <option value="completed">Completato</option>
                        <option value="failed">Fallito</option>
                        <option value="partially_refunded">Parzialmente rimborsato</option>
                        <option value="refunded">Rimborsato</option>
                    </select>

                    <select
                        value={methodFilter}
                        onChange={(event) => {
                            setMethodFilter(
                                event.target.value as PaymentMethodFilter,
                            )
                            setPage(1)
                        }}
                        className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                    >
                        <option value="all">Tutti i metodi</option>
                        <option value="cash">Contanti</option>
                        <option value="card">Carta</option>
                        <option value="bank_transfer">Bonifico</option>
                        <option value="online">Online</option>
                        <option value="other">Altro</option>
                    </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1">
                        <span className="text-[11px] text-content-subtle">
                            Dal giorno
                        </span>

                        <input
                            type="date"
                            value={fromDate}
                            max={toDate || undefined}
                            onChange={(event) => {
                                setFromDate(event.target.value)
                                setPage(1)
                            }}
                            className="glass-control min-h-10 w-full rounded-xl px-3 py-2 text-xs text-content outline-none"
                        />
                    </label>

                    <label className="space-y-1">
                        <span className="text-[11px] text-content-subtle">
                            Al giorno
                        </span>

                        <input
                            type="date"
                            value={toDate}
                            min={fromDate || undefined}
                            onChange={(event) => {
                                setToDate(event.target.value)
                                setPage(1)
                            }}
                            className="glass-control min-h-10 w-full rounded-xl px-3 py-2 text-xs text-content outline-none"
                        />
                    </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                    <p className="text-[11px] text-content-subtle">
                        La ricerca comprende numero fattura, paziente e riferimento del pagamento.
                    </p>

                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={resetFilters}
                        disabled={
                            !searchInput
                            && statusFilter === 'all'
                            && methodFilter === 'all'
                            && !fromDate
                            && !toDate
                        }
                    >
                        Azzera filtri
                    </Button>
                </div>
            </Card>

            {/* Payment directory */}
            <Card className="overflow-hidden">
                <div className="flex flex-col gap-2 border-b border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div>
                        <h2 className="text-base font-bold text-content">
                            Registro pagamenti
                        </h2>

                        <p className="mt-1 text-xs text-content-subtle">
                            Seleziona un'operazione per consultare i dettagli e lo storico dei rimborsi.
                        </p>
                    </div>

                    <p className="text-xs text-content-muted">
                        {payments?.from ?? 0}
                        {' – '}
                        {payments?.to ?? 0}
                        {' di '}
                        {payments?.total ?? 0}
                    </p>
                </div>

                {/* Loading */}
                {loading && (
                    <div className="flex items-center justify-center gap-3 p-12 text-sm text-content-muted">
                        <RefreshCw
                            size={17}
                            className="animate-spin text-violet-300"
                        />
                        Caricamento pagamenti...
                    </div>
                )}

                {/* Empty state */}
                {!loading && currentPayments.length === 0 && (
                    <div className="p-10 text-center sm:p-14">
                        <WalletCards
                            size={30}
                            className="mx-auto text-content-subtle"
                        />

                        <h3 className="mt-4 text-base font-semibold text-content">
                            Nessun pagamento trovato
                        </h3>

                        <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-content-muted">
                            Non risultano operazioni con i filtri selezionati.
                            Puoi modificare la ricerca oppure registrare un nuovo incasso.
                        </p>

                        <div className="mt-5 flex flex-wrap justify-center gap-2">
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={resetFilters}
                            >
                                Azzera filtri
                            </Button>

                            <Button
                                type="button"
                                size="sm"
                                onClick={openCreateForm}
                            >
                                <Plus size={14} />
                                Registra pagamento
                            </Button>
                        </div>
                    </div>
                )}

                {/* Desktop table */}
                {!loading && currentPayments.length > 0 && (
                    <div className="hidden overflow-x-auto md:block">
                        <table className="w-full min-w-[900px] text-left text-xs">
                            <thead className="bg-white/[0.035] text-content-muted">
                                <tr>
                                    <th className="px-5 py-4 font-semibold">
                                        Fattura / Paziente
                                    </th>
                                    <th className="px-4 py-4 font-semibold">
                                        Data
                                    </th>
                                    <th className="px-4 py-4 text-right font-semibold">
                                        Importo
                                    </th>
                                    <th className="px-4 py-4 text-right font-semibold">
                                        Netto
                                    </th>
                                    <th className="px-4 py-4 font-semibold">
                                        Metodo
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
                                {currentPayments.map((payment) => (
                                    <tr
                                        key={payment.id}
                                        className="transition-colors hover:bg-white/[0.025]"
                                    >
                                        <td className="px-5 py-4">
                                            <button
                                                type="button"
                                                className="text-left"
                                                onClick={() => {
                                                    void openPaymentDetails(payment)
                                                }}
                                            >
                                                <p className="font-semibold text-content transition-colors hover:text-violet-200">
                                                    {payment.invoice?.invoice_number
                                                        ?? `Pagamento #${payment.id}`}
                                                </p>

                                                <p className="mt-1 text-[11px] text-content-muted">
                                                    {getPatientName(payment)}
                                                </p>

                                                {payment.payment_reference && (
                                                    <p className="mt-1 text-[10px] text-content-subtle">
                                                        Rif. {payment.payment_reference}
                                                    </p>
                                                )}
                                            </button>
                                        </td>

                                        <td className="px-4 py-4 text-content-muted">
                                            {formatDateTime(payment.paid_at)}
                                        </td>

                                        <td className="px-4 py-4 text-right font-semibold text-content">
                                            {formatPrice(
                                                payment.amount,
                                                payment.currency,
                                            )}
                                        </td>

                                        <td className="px-4 py-4 text-right font-semibold text-emerald-200">
                                            {formatPrice(
                                                payment.amount_net,
                                                payment.currency,
                                            )}
                                        </td>

                                        <td className="px-4 py-4 text-content-muted">
                                            {methodLabel(payment.method)}
                                        </td>

                                        <td className="px-4 py-4">
                                            <Badge variant={statusVariant(payment.status)}>
                                                {statusLabel(payment.status)}
                                            </Badge>
                                        </td>

                                        <td className="px-5 py-4 text-right">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => {
                                                    void openPaymentDetails(payment)
                                                }}
                                            >
                                                Dettaglio
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Mobile cards */}
                {!loading && currentPayments.length > 0 && (
                    <div className="grid gap-3 p-3 md:hidden">
                        {currentPayments.map((payment) => (
                            <button
                                key={payment.id}
                                type="button"
                                onClick={() => {
                                    void openPaymentDetails(payment)
                                }}
                                className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 text-left transition-colors hover:bg-white/[0.05]"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="break-all font-semibold text-content">
                                            {payment.invoice?.invoice_number
                                                ?? `Pagamento #${payment.id}`}
                                        </p>

                                        <p className="mt-1 text-xs text-content-muted">
                                            {getPatientName(payment)}
                                        </p>
                                    </div>

                                    <Badge variant={statusVariant(payment.status)}>
                                        {statusLabel(payment.status)}
                                    </Badge>
                                </div>

                                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-3">
                                    <div>
                                        <p className="text-[10px] text-content-subtle">
                                            Importo originario
                                        </p>

                                        <p className="mt-1 text-sm font-semibold text-content">
                                            {formatPrice(
                                                payment.amount,
                                                payment.currency,
                                            )}
                                        </p>
                                    </div>

                                    <div>
                                        <p className="text-[10px] text-content-subtle">
                                            Incassato netto
                                        </p>

                                        <p className="mt-1 text-sm font-semibold text-emerald-200">
                                            {formatPrice(
                                                payment.amount_net,
                                                payment.currency,
                                            )}
                                        </p>
                                    </div>
                                </div>

                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-content-subtle">
                                    <span>{methodLabel(payment.method)}</span>

                                    <span>{formatDateTime(payment.paid_at)}</span>
                                </div>

                                {payment.refunds_count > 0 && (
                                    <p className="mt-3 text-[10px] text-violet-200">
                                        {payment.refunds_count} operazioni di rimborso
                                    </p>
                                )}
                            </button>
                        ))}
                    </div>
                )}

                {/* Pagination */}
                {!loading && payments && payments.last_page > 1 && (
                    <div className="flex flex-col gap-3 border-t border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-content-muted">
                            Pagina {payments.current_page} di {payments.last_page}
                        </p>

                        <div className="flex items-center justify-end gap-2">
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={page <= 1}
                                onClick={() => setPage((current) => current - 1)}
                            >
                                <ChevronLeft size={15} />
                                Precedente
                            </Button>

                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={page >= payments.last_page}
                                onClick={() => setPage((current) => current + 1)}
                            >
                                Successiva
                                <ChevronRight size={15} />
                            </Button>
                        </div>
                    </div>
                )}
            </Card>

            {/* Detail loading feedback */}
            {detailLoading && (
                <div className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-xl border border-white/15 bg-[#11152c] px-4 py-3 text-xs text-content shadow-xl">
                    <RefreshCw
                        size={14}
                        className="animate-spin text-violet-300"
                    />
                    Apertura dettaglio pagamento...
                </div>
            )}

            {/* Create payment modal */}
            {showEditor && (
                <PaymentEditorModal
                    onClose={() => {
                        setShowEditor(false)
                    }}
                    onSaved={handlePaymentSaved}
                />
            )}

            {/* Payment detail modal */}
            {showDetails && selectedPayment && (
                <PaymentDetailsModal
                    payment={selectedPayment}
                    busy={actionLoading}
                    error={modalError}
                    onClose={closeDetails}
                    onUpdateStatus={handleUpdatePaymentStatus}
                    onCreateRefund={handleCreateRefund}
                    onUpdateRefundStatus={handleUpdateRefundStatus}
                />
            )}
        </section>
    )
}
