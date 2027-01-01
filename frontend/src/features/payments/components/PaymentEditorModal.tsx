import { useEffect, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import {
    CalendarDays,
    CreditCard,
    WalletCards,
    X,
} from 'lucide-react'

import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'

import {
    createPayment,
    getPaymentInvoiceOptions,
} from '../services/paymentService'

import type {
    PaymentDetail,
    PaymentInvoiceOption,
    PaymentMethod,
    PaymentPayload,
} from '../types/payment'

interface Props {
    onClose: () => void
    onSaved: (payment: PaymentDetail) => void
}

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
            return 'Non disponi dei permessi necessari per registrare pagamenti.'
        }

        if (status === 404) {
            return 'La fattura selezionata non è più disponibile.'
        }

        return (
            validationMessage
            ?? error.response?.data?.message
            ?? 'Non è stato possibile registrare il pagamento.'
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

function getToday(): string {
    const today = new Date()

    const year = today.getFullYear()
    const month = String(today.getMonth() + 1).padStart(2, '0')
    const day = String(today.getDate()).padStart(2, '0')

    return `${year}-${month}-${day}`
}

function getPatientName(
    invoice: PaymentInvoiceOption,
): string {
    return invoice.patient
        ? `${invoice.patient.first_name} ${invoice.patient.last_name}`
        : 'Paziente non disponibile'
}

export function PaymentEditorModal({
    onClose,
    onSaved,
}: Props) {
    const [invoices, setInvoices] = useState<PaymentInvoiceOption[]>([])
    const [selectedInvoice, setSelectedInvoice] =
        useState<PaymentInvoiceOption | null>(null)

    const [search, setSearch] = useState('')
    const [loadingOptions, setLoadingOptions] = useState(true)
    const [saving, setSaving] = useState(false)

    const [error, setError] = useState<string | null>(null)

    const [amount, setAmount] = useState('')
    const [method, setMethod] = useState<PaymentMethod>('card')
    const [status, setStatus] =
        useState<'pending' | 'completed'>('completed')

    const [paymentReference, setPaymentReference] = useState('')
    const [paidAt, setPaidAt] = useState(getToday())
    const [notes, setNotes] = useState('')

    /*
     * Load payable invoices and support server-side search.
     */
    useEffect(() => {
        let active = true

        const timeout = window.setTimeout(async () => {
            setLoadingOptions(true)
            setError(null)

            try {
                const response = await getPaymentInvoiceOptions(search)

                if (active) {
                    setInvoices(response.invoices)

                    setSelectedInvoice((current) => {
                        if (!current) {
                            return null
                        }

                        return (
                            response.invoices.find(
                                (invoice) => invoice.id === current.id,
                            ) ?? current
                        )
                    })
                }
            } catch (requestError: unknown) {
                if (active) {
                    setError(getErrorMessage(requestError))
                }
            } finally {
                if (active) {
                    setLoadingOptions(false)
                }
            }
        }, 300)

        return () => {
            active = false
            window.clearTimeout(timeout)
        }
    }, [search])

    function resetAmount() {
        setAmount('')
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        setError(null)

        if (!selectedInvoice) {
            setError('Seleziona una fattura prima di continuare.')
            return
        }

        const amountCents = Math.round(Number(amount) * 100)

        const availableCents = Math.round(
            Number(selectedInvoice.amount_available) * 100,
        )

        if (!Number.isFinite(amountCents) || amountCents <= 0) {
            setError('Inserisci un importo valido maggiore di zero.')
            return
        }

        if (amountCents > availableCents) {
            setError(
                'L’importo supera il saldo ancora disponibile della fattura.',
            )
            return
        }

        if (status === 'completed' && !paidAt) {
            setError('Inserisci la data del pagamento.')
            return
        }

        const payload: PaymentPayload = {
            invoice_id: selectedInvoice.id,
            amount: (amountCents / 100).toFixed(2),
            method,
            status,
            payment_reference: paymentReference.trim() || null,
            paid_at: status === 'completed' ? paidAt : null,
            notes: notes.trim() || null,
        }

        setSaving(true)

        try {
            const payment = await createPayment(payload)

            onSaved(payment)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSaving(false)
        }
    }

    /*
     * Keep the selected invoice available even when search results change.
     */
    const visibleInvoices = selectedInvoice
        && !invoices.some(
            (invoice) => invoice.id === selectedInvoice.id,
        )
        ? [selectedInvoice, ...invoices]
        : invoices

    const amountIsValid = (
        amount.trim() !== ''
        && Number.isFinite(Number(amount))
        && Number(amount) > 0
        && selectedInvoice !== null
        && Math.round(Number(amount) * 100)
            <= Math.round(Number(selectedInvoice.amount_available) * 100)
    )

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-md sm:p-6"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !saving) {
                    onClose()
                }
            }}
        >
            <form
                onSubmit={handleSubmit}
                aria-labelledby="payment-editor-title"
                className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#11152c] shadow-2xl shadow-black/40"
            >
                {/* Header */}
                <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5 sm:p-6">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-300">
                            ClinicFlow / Amministrazione
                        </p>

                        <h2
                            id="payment-editor-title"
                            className="mt-2 text-xl font-bold text-content sm:text-2xl"
                        >
                            Registra pagamento
                        </h2>

                        <p className="mt-2 text-xs leading-5 text-content-muted">
                            Registra un nuovo incasso associandolo a una fattura
                            ancora da saldare.
                        </p>
                    </div>

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={onClose}
                        disabled={saving}
                        aria-label="Chiudi"
                    >
                        <X size={18} />
                    </Button>
                </div>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
                    {error && (
                        <div
                            role="alert"
                            className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-4 text-sm text-rose-200"
                        >
                            {error}
                        </div>
                    )}

                    {/* Invoice selection */}
                    <section className="space-y-3">
                        <div>
                            <h3 className="text-sm font-bold text-content">
                                Fattura da incassare
                            </h3>

                            <p className="mt-1 text-xs text-content-muted">
                                Sono disponibili soltanto fatture emesse con
                                un saldo ancora da riscuotere.
                            </p>
                        </div>

                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Cerca fattura o paziente..."
                            disabled={saving}
                            className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                        />

                        <select
                            required
                            value={selectedInvoice?.id ?? ''}
                            disabled={saving || loadingOptions}
                            onChange={(event) => {
                                const selected = invoices.find(
                                    (invoice) => invoice.id === Number(event.target.value),
                                )

                                setSelectedInvoice(selected ?? null)
                                resetAmount()
                                setError(null)
                            }}
                            className="glass-control min-h-12 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                        >
                            <option value="">
                                {loadingOptions
                                    ? 'Caricamento fatture...'
                                    : 'Seleziona una fattura'}
                            </option>

                            {visibleInvoices.map((invoice) => (
                                <option
                                    key={invoice.id}
                                    value={invoice.id}
                                >
                                    {invoice.invoice_number}
                                    {' — '}
                                    {getPatientName(invoice)}
                                    {' — '}
                                    Residuo: {formatPrice(
                                        invoice.amount_available,
                                        invoice.currency,
                                    )}
                                </option>
                            ))}
                        </select>

                        {!loadingOptions && visibleInvoices.length === 0 && (
                            <p className="text-xs text-content-subtle">
                                Non sono disponibili fatture con importi da incassare.
                            </p>
                        )}
                    </section>

                    {/* Selected invoice summary */}
                    {selectedInvoice && (
                        <Card className="space-y-3 border border-violet-300/15 bg-gradient-to-br from-violet-400/[0.08] to-transparent p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="text-xs text-content-muted">
                                        {selectedInvoice.invoice_number}
                                    </p>

                                    <p className="mt-1 font-semibold text-content">
                                        {getPatientName(selectedInvoice)}
                                    </p>

                                    <p className="mt-1 text-[10px] text-content-subtle">
                                        {selectedInvoice.patient?.patient_number ?? '—'}
                                    </p>
                                </div>

                                <Badge variant={
                                    selectedInvoice.status === 'overdue'
                                        ? 'danger'
                                        : selectedInvoice.status === 'partially_paid'
                                            ? 'warning'
                                            : 'info'
                                }>
                                    {selectedInvoice.status === 'overdue'
                                        ? 'Scaduta'
                                        : selectedInvoice.status === 'partially_paid'
                                            ? 'Parzialmente pagata'
                                            : 'Emessa'}
                                </Badge>
                            </div>

                            <div className="grid gap-3 border-t border-white/10 pt-3 sm:grid-cols-3">
                                <div>
                                    <p className="text-[10px] text-content-subtle">
                                        Totale fattura
                                    </p>

                                    <p className="mt-1 text-sm font-semibold text-content">
                                        {formatPrice(
                                            selectedInvoice.total,
                                            selectedInvoice.currency,
                                        )}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-[10px] text-content-subtle">
                                        Già incassato
                                    </p>

                                    <p className="mt-1 text-sm font-semibold text-emerald-200">
                                        {formatPrice(
                                            selectedInvoice.amount_paid,
                                            selectedInvoice.currency,
                                        )}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-[10px] text-content-subtle">
                                        Disponibile da registrare
                                    </p>

                                    <p className="mt-1 text-sm font-bold text-violet-200">
                                        {formatPrice(
                                            selectedInvoice.amount_available,
                                            selectedInvoice.currency,
                                        )}
                                    </p>
                                </div>
                            </div>
                        </Card>
                    )}

                    {/* Payment amount */}
                    <section className="space-y-3">
                        <div>
                            <h3 className="text-sm font-bold text-content">
                                Dati del pagamento
                            </h3>

                            <p className="mt-1 text-xs text-content-muted">
                                L'importo può essere inferiore al residuo per
                                registrare un incasso parziale.
                            </p>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="space-y-2">
                                <span className="text-xs font-medium text-content-muted">
                                    Importo *
                                </span>

                                <input
                                    required
                                    type="number"
                                    min="0.01"
                                    max={selectedInvoice?.amount_available ?? undefined}
                                    step="0.01"
                                    value={amount}
                                    onChange={(event) => setAmount(event.target.value)}
                                    disabled={!selectedInvoice || saving}
                                    placeholder="0,00"
                                    className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                                />

                                {selectedInvoice && (
                                    <span className="block text-[10px] text-content-subtle">
                                        Massimo disponibile: {formatPrice(
                                            selectedInvoice.amount_available,
                                            selectedInvoice.currency,
                                        )}
                                    </span>
                                )}
                            </label>

                            <label className="space-y-2">
                                <span className="text-xs font-medium text-content-muted">
                                    Metodo di pagamento *
                                </span>

                                <select
                                    required
                                    value={method}
                                    onChange={(event) => setMethod(
                                        event.target.value as PaymentMethod,
                                    )}
                                    disabled={saving}
                                    className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                                >
                                    <option value="cash">Contanti</option>
                                    <option value="card">Carta</option>
                                    <option value="bank_transfer">Bonifico bancario</option>
                                    <option value="online">Pagamento online</option>
                                    <option value="other">Altro</option>
                                </select>
                            </label>
                        </div>
                    </section>

                    {/* Status and date */}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="space-y-2">
                            <span className="text-xs font-medium text-content-muted">
                                Stato iniziale
                            </span>

                            <select
                                value={status}
                                onChange={(event) => setStatus(
                                    event.target.value as 'pending' | 'completed',
                                )}
                                disabled={saving}
                                className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                            >
                                <option value="completed">Completato</option>
                                <option value="pending">In attesa</option>
                            </select>
                        </label>

                        <label className="space-y-2">
                            <span className="text-xs font-medium text-content-muted">
                                Data pagamento
                            </span>

                            <span className="relative block">
                                <CalendarDays
                                    size={15}
                                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle"
                                />

                                <input
                                    type="date"
                                    value={paidAt}
                                    onChange={(event) => setPaidAt(event.target.value)}
                                    disabled={saving || status === 'pending'}
                                    required={status === 'completed'}
                                    className="glass-control min-h-11 w-full rounded-xl py-2 pl-9 pr-3 text-sm text-content outline-none"
                                />
                            </span>
                        </label>
                    </div>

                    {/* Reference and notes */}
                    <div className="space-y-3">
                        <label className="block space-y-2">
                            <span className="text-xs font-medium text-content-muted">
                                Riferimento transazione
                            </span>

                            <input
                                type="text"
                                maxLength={100}
                                value={paymentReference}
                                onChange={(event) => setPaymentReference(event.target.value)}
                                disabled={saving}
                                placeholder="Es. TRX-2026-001"
                                className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                            />
                        </label>

                        <label className="block space-y-2">
                            <span className="text-xs font-medium text-content-muted">
                                Note
                            </span>

                            <textarea
                                rows={3}
                                maxLength={20000}
                                value={notes}
                                onChange={(event) => setNotes(event.target.value)}
                                disabled={saving}
                                placeholder="Aggiungi eventuali informazioni sul pagamento..."
                                className="glass-control min-h-24 w-full resize-y rounded-xl px-3 py-2 text-sm text-content outline-none"
                            />
                        </label>
                    </div>

                    {status === 'pending' && (
                        <div className="rounded-xl border border-amber-300/20 bg-amber-400/[0.07] p-3 text-xs leading-5 text-amber-100">
                            Il pagamento resterà in attesa. L'importo verrà
                            temporaneamente riservato, ma non aumenterà ancora
                            la somma effettivamente incassata.
                        </div>
                    )}

                    {selectedInvoice && amountIsValid && (
                        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300/15 bg-emerald-400/[0.06] p-3">
                            <div className="flex items-center gap-2 text-xs text-content-muted">
                                <WalletCards
                                    size={16}
                                    className="text-emerald-300"
                                />
                                Importo da registrare
                            </div>

                            <p className="text-sm font-bold text-emerald-200">
                                {formatPrice(
                                    Number(amount),
                                    selectedInvoice.currency,
                                )}
                            </p>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex flex-col-reverse gap-2 border-t border-white/10 bg-[#11152c]/95 p-4 sm:flex-row sm:justify-end sm:p-5">
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={onClose}
                        disabled={saving}
                    >
                        Annulla
                    </Button>

                    <Button
                        type="submit"
                        disabled={
                            saving
                            || loadingOptions
                            || !selectedInvoice
                            || !amountIsValid
                        }
                    >
                        <CreditCard size={15} />
                        {saving ? 'Registrazione...' : 'Registra pagamento'}
                    </Button>
                </div>
            </form>
        </div>
    )
}
