import { useState, type FormEvent } from 'react'
import {
    CheckCircle2,
    FileText,
    RotateCcw,
    UserRound,
    X,
    XCircle,
} from 'lucide-react'

import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'

import type {
    PaymentDetail,
    PaymentMethod,
    PaymentRefund,
    PaymentRefundPayload,
    PaymentStatus,
} from '../types/payment'

interface Props {
    payment: PaymentDetail
    busy: boolean
    error: string | null
    onClose: () => void
    onUpdateStatus: (
        status: 'completed' | 'failed',
    ) => Promise<boolean>
    onCreateRefund: (
        payload: PaymentRefundPayload,
    ) => Promise<boolean>
    onUpdateRefundStatus: (
        refundId: number,
        status: 'completed' | 'failed',
    ) => Promise<boolean>
}

const methodLabels: Record<PaymentMethod, string> = {
    cash: 'Contanti',
    card: 'Carta',
    bank_transfer: 'Bonifico bancario',
    online: 'Pagamento online',
    other: 'Altro',
}

const paymentStatusLabels: Record<PaymentStatus, string> = {
    pending: 'In attesa',
    completed: 'Completato',
    failed: 'Fallito',
    partially_refunded: 'Parzialmente rimborsato',
    refunded: 'Rimborsato',
}

function paymentStatusVariant(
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

function refundStatusLabel(
    status: PaymentRefund['status'],
): string {
    const labels = {
        pending: 'In attesa',
        completed: 'Completato',
        failed: 'Fallito',
    } as const

    return labels[status]
}

function refundStatusVariant(
    status: PaymentRefund['status'],
): 'success' | 'warning' | 'danger' {
    const variants = {
        pending: 'warning',
        completed: 'success',
        failed: 'danger',
    } as const

    return variants[status]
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

export function PaymentDetailsModal({
    payment,
    busy,
    error,
    onClose,
    onUpdateStatus,
    onCreateRefund,
    onUpdateRefundStatus,
}: Props) {
    const [showRefundForm, setShowRefundForm] = useState(false)

    const [refundAmount, setRefundAmount] = useState('')
    const [refundMethod, setRefundMethod] =
        useState<PaymentMethod>(payment.method)

    const [refundStatus, setRefundStatus] =
        useState<'pending' | 'completed'>('pending')

    const [refundReference, setRefundReference] = useState('')
    const [refundReason, setRefundReason] = useState('')
    const [refundNotes, setRefundNotes] = useState('')

    const canRefund = (
        ['completed', 'partially_refunded'].includes(payment.status)
        && Number(payment.amount_refundable) > 0
    )

    const canUpdatePayment = payment.status === 'pending'

    async function submitRefund(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        const cents = Math.round(Number(refundAmount) * 100)
        const refundableCents = Math.round(
            Number(payment.amount_refundable) * 100,
        )

        if (!Number.isFinite(cents) || cents <= 0) {
            return
        }

        if (cents > refundableCents) {
            return
        }

        const reason = refundReason.trim()

        if (reason.length < 5 || reason.length > 2000) {
            return
        }

        const payload: PaymentRefundPayload = {
            amount: (cents / 100).toFixed(2),
            method: refundMethod,
            status: refundStatus,
            refund_reference: refundReference.trim() || null,
            reason,
            notes: refundNotes.trim() || null,
        }

        const success = await onCreateRefund(payload)

        if (success) {
            setShowRefundForm(false)
            setRefundAmount('')
            setRefundReference('')
            setRefundReason('')
            setRefundNotes('')
            setRefundStatus('pending')
            setRefundMethod(payment.method)
        }
    }

    const refundAmountValid = (
        refundAmount.trim() !== ''
        && Number.isFinite(Number(refundAmount))
        && Number(refundAmount) > 0
        && Math.round(Number(refundAmount) * 100)
            <= Math.round(Number(payment.amount_refundable) * 100)
    )

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-md sm:p-6"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !busy) {
                    onClose()
                }
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="payment-details-title"
                className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#11152c] shadow-2xl shadow-black/40"
            >
                {/* Header */}
                <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5 sm:p-6">
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-300">
                            ClinicFlow / Amministrazione
                        </p>

                        <h2
                            id="payment-details-title"
                            className="mt-2 break-all text-xl font-bold text-content sm:text-2xl"
                        >
                            Pagamento #{payment.id}
                        </h2>

                        <div className="mt-2 flex flex-wrap items-center gap-2">
                            <Badge variant={paymentStatusVariant(payment.status)}>
                                {paymentStatusLabels[payment.status]}
                            </Badge>

                            <Badge variant="neutral">
                                {methodLabels[payment.method]}
                            </Badge>
                        </div>
                    </div>

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={onClose}
                        disabled={busy}
                        aria-label="Chiudi dettaglio"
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

                    {/* Patient and invoice */}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Card className="p-4">
                            <div className="flex items-center gap-2 text-xs text-content-muted">
                                <UserRound
                                    size={15}
                                    className="text-violet-300"
                                />
                                Paziente
                            </div>

                            <p className="mt-3 font-semibold text-content">
                                {payment.invoice?.patient
                                    ? `${payment.invoice.patient.first_name} ${payment.invoice.patient.last_name}`
                                    : 'Paziente non disponibile'}
                            </p>

                            <p className="mt-1 text-xs text-content-subtle">
                                {payment.invoice?.patient?.patient_number ?? '—'}
                            </p>
                        </Card>

                        <Card className="p-4">
                            <div className="flex items-center gap-2 text-xs text-content-muted">
                                <FileText
                                    size={15}
                                    className="text-cyan-300"
                                />
                                Fattura associata
                            </div>

                            <p className="mt-3 font-semibold text-content">
                                {payment.invoice?.invoice_number ?? 'Fattura non disponibile'}
                            </p>

                            <p className="mt-1 text-xs text-content-subtle">
                                {payment.invoice
                                    ? `Scadenza: ${payment.invoice.due_date ?? 'Non specificata'}`
                                    : '—'}
                            </p>
                        </Card>
                    </div>

                    {/* Payment information */}
                    <Card className="p-4 sm:p-5">
                        <h3 className="text-sm font-bold text-content">
                            Riepilogo economico
                        </h3>

                        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            <div>
                                <p className="text-[10px] text-content-subtle">
                                    Importo originario
                                </p>

                                <p className="mt-1 text-lg font-bold text-content">
                                    {formatPrice(payment.amount, payment.currency)}
                                </p>
                            </div>

                            <div>
                                <p className="text-[10px] text-content-subtle">
                                    Importo rimborsato
                                </p>

                                <p className="mt-1 text-lg font-bold text-rose-200">
                                    {formatPrice(
                                        payment.amount_refunded,
                                        payment.currency,
                                    )}
                                </p>
                            </div>

                            <div>
                                <p className="text-[10px] text-content-subtle">
                                    Importo netto
                                </p>

                                <p className="mt-1 text-lg font-bold text-emerald-200">
                                    {formatPrice(
                                        payment.amount_net,
                                        payment.currency,
                                    )}
                                </p>
                            </div>

                            <div>
                                <p className="text-[10px] text-content-subtle">
                                    Ancora rimborsabile
                                </p>

                                <p className="mt-1 text-lg font-bold text-violet-200">
                                    {formatPrice(
                                        payment.amount_refundable,
                                        payment.currency,
                                    )}
                                </p>
                            </div>
                        </div>
                    </Card>

                    {/* Payment details */}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Card className="space-y-3 p-4">
                            <h3 className="text-sm font-bold text-content">
                                Registrazione
                            </h3>

                            <div className="flex items-start justify-between gap-3 text-xs">
                                <span className="text-content-muted">
                                    Riferimento
                                </span>

                                <span className="break-all text-right text-content">
                                    {payment.payment_reference ?? 'Non specificato'}
                                </span>
                            </div>

                            <div className="flex items-center justify-between gap-3 text-xs">
                                <span className="text-content-muted">
                                    Data incasso
                                </span>

                                <span className="text-right text-content">
                                    {formatDateTime(payment.paid_at)}
                                </span>
                            </div>

                            <div className="flex items-center justify-between gap-3 text-xs">
                                <span className="text-content-muted">
                                    Registrato da
                                </span>

                                <span className="text-right text-content">
                                    {payment.receiver_name ?? 'Non disponibile'}
                                </span>
                            </div>
                        </Card>

                        <Card className="space-y-3 p-4">
                            <h3 className="text-sm font-bold text-content">
                                Dati fattura
                            </h3>

                            <div className="flex items-center justify-between gap-3 text-xs">
                                <span className="text-content-muted">
                                    Totale fattura
                                </span>

                                <span className="font-semibold text-content">
                                    {formatPrice(
                                        payment.invoice?.total ?? 0,
                                        payment.currency,
                                    )}
                                </span>
                            </div>

                            <div className="flex items-center justify-between gap-3 text-xs">
                                <span className="text-content-muted">
                                    Incassato netto
                                </span>

                                <span className="font-semibold text-emerald-200">
                                    {formatPrice(
                                        payment.invoice?.amount_paid ?? 0,
                                        payment.currency,
                                    )}
                                </span>
                            </div>

                            <div className="flex items-center justify-between gap-3 text-xs">
                                <span className="text-content-muted">
                                    Data registrazione
                                </span>

                                <span className="text-right text-content">
                                    {formatDateTime(payment.created_at)}
                                </span>
                            </div>
                        </Card>
                    </div>

                    {payment.notes && (
                        <Card className="p-4">
                            <h3 className="text-sm font-bold text-content">
                                Note del pagamento
                            </h3>

                            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-content-muted">
                                {payment.notes}
                            </p>
                        </Card>
                    )}

                    {/* Refund history */}
                    <Card className="overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
                            <div>
                                <h3 className="text-sm font-bold text-content">
                                    Storico rimborsi
                                </h3>

                                <p className="mt-1 text-xs text-content-muted">
                                    Operazioni registrate sul pagamento.
                                </p>
                            </div>

                            <Badge variant="neutral">
                                {payment.refunds.length} operazioni
                            </Badge>
                        </div>

                        {payment.refunds.length === 0 ? (
                            <div className="p-6 text-center">
                                <RotateCcw
                                    size={24}
                                    className="mx-auto text-content-subtle"
                                />

                                <p className="mt-3 text-sm font-medium text-content">
                                    Nessun rimborso registrato
                                </p>

                                <p className="mt-1 text-xs text-content-subtle">
                                    Le operazioni di rimborso appariranno qui.
                                </p>
                            </div>
                        ) : (
                            <div className="divide-y divide-white/[0.07]">
                                {payment.refunds.map((refund) => (
                                    <div
                                        key={refund.id}
                                        className="space-y-3 p-4"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <p className="font-semibold text-content">
                                                        {formatPrice(
                                                            refund.amount,
                                                            refund.currency,
                                                        )}
                                                    </p>

                                                    <Badge
                                                        variant={refundStatusVariant(
                                                            refund.status,
                                                        )}
                                                    >
                                                        {refundStatusLabel(
                                                            refund.status,
                                                        )}
                                                    </Badge>
                                                </div>

                                                <p className="mt-1 text-[10px] text-content-subtle">
                                                    Rimborso #{refund.id}
                                                    {refund.refund_reference
                                                        ? ` · ${refund.refund_reference}`
                                                        : ''}
                                                </p>
                                            </div>

                                            <div className="text-right">
                                                <p className="text-xs text-content-muted">
                                                    {formatDateTime(refund.refunded_at)}
                                                </p>

                                                <p className="mt-1 text-[10px] text-content-subtle">
                                                    {methodLabels[refund.method]}
                                                </p>
                                            </div>
                                        </div>

                                        <div>
                                            <p className="text-xs font-medium text-content">
                                                Motivazione
                                            </p>

                                            <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-content-muted">
                                                {refund.reason}
                                            </p>
                                        </div>

                                        {refund.refund_reference && (
                                            <p className="text-[10px] text-content-subtle">
                                                Riferimento: {refund.refund_reference}
                                            </p>
                                        )}

                                        {refund.notes && (
                                            <p className="text-xs text-content-muted">
                                                Note: {refund.notes}
                                            </p>
                                        )}

                                        {refund.creator_name && (
                                            <p className="text-[10px] text-content-subtle">
                                                Registrato da {refund.creator_name}
                                            </p>
                                        )}

                                        {refund.status === 'pending' && (
                                            <div className="flex flex-wrap justify-end gap-2 border-t border-white/[0.06] pt-3">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="danger"
                                                    disabled={busy}
                                                    onClick={() => {
                                                        void onUpdateRefundStatus(
                                                            refund.id,
                                                            'failed',
                                                        )
                                                    }}
                                                >
                                                    <XCircle size={13} />
                                                    Segna fallito
                                                </Button>

                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    disabled={busy}
                                                    onClick={() => {
                                                        void onUpdateRefundStatus(
                                                            refund.id,
                                                            'completed',
                                                        )
                                                    }}
                                                >
                                                    <CheckCircle2 size={13} />
                                                    Completa rimborso
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </Card>

                    {/* Refund editor */}
                    {showRefundForm && (
                        <Card className="space-y-4 border border-rose-300/20 bg-rose-400/[0.045] p-4 sm:p-5">
                            <div>
                                <h3 className="text-sm font-bold text-content">
                                    Nuovo rimborso
                                </h3>

                                <p className="mt-1 text-xs leading-5 text-content-muted">
                                    Puoi rimborsare soltanto l'importo ancora
                                    disponibile. Ogni operazione sarà conservata
                                    nello storico.
                                </p>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <label className="space-y-2">
                                    <span className="text-xs text-content-muted">
                                        Importo *
                                    </span>

                                    <input
                                        type="number"
                                        min="0.01"
                                        max={payment.amount_refundable}
                                        step="0.01"
                                        value={refundAmount}
                                        onChange={(event) => setRefundAmount(event.target.value)}
                                        placeholder="0,00"
                                        disabled={busy}
                                        className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                                    />

                                    <span className="block text-[10px] text-content-subtle">
                                        Massimo: {formatPrice(
                                            payment.amount_refundable,
                                            payment.currency,
                                        )}
                                    </span>
                                </label>

                                <label className="space-y-2">
                                    <span className="text-xs text-content-muted">
                                        Metodo di rimborso
                                    </span>

                                    <select
                                        value={refundMethod}
                                        onChange={(event) => setRefundMethod(
                                            event.target.value as PaymentMethod,
                                        )}
                                        disabled={busy}
                                        className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                                    >
                                        <option value="cash">Contanti</option>
                                        <option value="card">Carta</option>
                                        <option value="bank_transfer">Bonifico bancario</option>
                                        <option value="online">Pagamento online</option>
                                        <option value="other">Altro</option>
                                    </select>
                                </label>

                                <label className="space-y-2">
                                    <span className="text-xs text-content-muted">
                                        Stato iniziale
                                    </span>

                                    <select
                                        value={refundStatus}
                                        onChange={(event) => setRefundStatus(
                                            event.target.value as 'pending' | 'completed',
                                        )}
                                        disabled={busy}
                                        className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                                    >
                                        <option value="pending">In attesa</option>
                                        <option value="completed">Completato</option>
                                    </select>
                                </label>

                                <label className="space-y-2">
                                    <span className="text-xs text-content-muted">
                                        Riferimento rimborso
                                    </span>

                                    <input
                                        type="text"
                                        maxLength={100}
                                        value={refundReference}
                                        onChange={(event) => setRefundReference(event.target.value)}
                                        disabled={busy}
                                        placeholder="Es. REF-2026-001"
                                        className="glass-control min-h-11 w-full rounded-xl px-3 py-2 text-sm text-content outline-none"
                                    />
                                </label>
                            </div>

                            <label className="block space-y-2">
                                <span className="text-xs text-content-muted">
                                    Motivazione *
                                </span>

                                <textarea
                                    required
                                    minLength={5}
                                    maxLength={2000}
                                    rows={3}
                                    value={refundReason}
                                    onChange={(event) => setRefundReason(event.target.value)}
                                    disabled={busy}
                                    placeholder="Descrivi il motivo del rimborso..."
                                    className="glass-control min-h-24 w-full resize-y rounded-xl px-3 py-2 text-sm text-content outline-none"
                                />
                            </label>

                            <label className="block space-y-2">
                                <span className="text-xs text-content-muted">
                                    Note
                                </span>

                                <textarea
                                    rows={2}
                                    maxLength={20000}
                                    value={refundNotes}
                                    onChange={(event) => setRefundNotes(event.target.value)}
                                    disabled={busy}
                                    placeholder="Informazioni aggiuntive..."
                                    className="glass-control min-h-20 w-full resize-y rounded-xl px-3 py-2 text-sm text-content outline-none"
                                />
                            </label>

                            {refundStatus === 'pending' && (
                                <div className="rounded-xl border border-amber-300/20 bg-amber-400/[0.07] p-3 text-xs leading-5 text-amber-100">
                                    Il rimborso in attesa riserverà l'importo,
                                    ma non ridurrà immediatamente l'incasso netto.
                                </div>
                            )}

                            <div className="flex flex-wrap justify-end gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    disabled={busy}
                                    onClick={() => setShowRefundForm(false)}
                                >
                                    Indietro
                                </Button>

                                <Button
                                    type="button"
                                    size="sm"
                                    variant="danger"
                                    disabled={
                                        busy
                                        || !refundAmountValid
                                        || refundReason.trim().length < 5
                                    }
                                    onClick={(event) => {
                                        const form = event.currentTarget.closest(
                                            '[role="dialog"]',
                                        )

                                        const formElement = form?.querySelector(
                                            'form',
                                        )

                                        if (formElement instanceof HTMLFormElement) {
                                            formElement.requestSubmit()
                                        } else {
                                            const syntheticEvent = {
                                                preventDefault: () => {},
                                            } as FormEvent<HTMLFormElement>

                                            void submitRefund(syntheticEvent)
                                        }
                                    }}
                                >
                                    <RotateCcw size={14} />
                                    Registra rimborso
                                </Button>
                            </div>
                        </Card>
                    )}

                    <p className="text-[10px] leading-5 text-content-subtle">
                        Le registrazioni dei pagamenti e dei rimborsi sono
                        operazioni amministrative dimostrative. Ogni rimborso
                        completato aggiorna automaticamente l'importo netto
                        incassato e il saldo della fattura.
                    </p>
                </div>

                {/* Footer */}
                <div className="flex flex-col gap-3 border-t border-white/10 bg-[#11152c]/95 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-5">
                    <div>
                        {canUpdatePayment && (
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="danger"
                                    disabled={busy}
                                    onClick={() => {
                                        void onUpdateStatus('failed')
                                    }}
                                >
                                    <XCircle size={14} />
                                    Segna fallito
                                </Button>

                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => {
                                        void onUpdateStatus('completed')
                                    }}
                                >
                                    <CheckCircle2 size={14} />
                                    Completa pagamento
                                </Button>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                        {canRefund && !showRefundForm && (
                            <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                disabled={busy}
                                onClick={() => setShowRefundForm(true)}
                            >
                                <RotateCcw size={14} />
                                Nuovo rimborso
                            </Button>
                        )}

                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={onClose}
                            disabled={busy}
                        >
                            Chiudi
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    )
}
