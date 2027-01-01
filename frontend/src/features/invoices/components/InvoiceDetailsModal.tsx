import { useState } from 'react'
import {
    CalendarDays,
    CheckCircle2,
    Clock3,
    FileText,
    Pencil,
    Send,
    X,
    XCircle,
} from 'lucide-react'

import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'

import type {
    InvoiceDetail,
    InvoiceStatus,
} from '../types/invoice'

interface Props {
    invoice: InvoiceDetail
    busy: boolean
    error: string | null
    onClose: () => void
    onEdit: () => void
    onIssue: () => void
    onVoid: (reason: string) => void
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

export function InvoiceDetailsModal({
    invoice,
    busy,
    error,
    onClose,
    onEdit,
    onIssue,
    onVoid,
}: Props) {
    const [showVoidForm, setShowVoidForm] = useState(false)
    const [voidReason, setVoidReason] = useState('')

    const canIssue = invoice.status === 'draft'

    const canVoid = [
        'draft',
        'issued',
        'overdue',
    ].includes(invoice.status)

    const currency = invoice.currency || 'EUR'

    function submitVoid() {
        const reason = voidReason.trim()

        if (reason.length < 5 || reason.length > 2000) {
            return
        }

        onVoid(reason)
    }

    return (
        <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-md sm:p-6"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !busy) {
                    onClose()
                }
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="invoice-details-title"
                className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#11152c] shadow-2xl shadow-black/40"
            >
                <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5 sm:p-6">
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-300">
                            ClinicFlow / Amministrazione
                        </p>

                        <h2
                            id="invoice-details-title"
                            className="mt-2 break-all text-xl font-bold text-content sm:text-2xl"
                        >
                            {invoice.invoice_number}
                        </h2>

                        <div className="mt-2">
                            <Badge variant={statusVariant(invoice.status)}>
                                {statusLabel(invoice.status)}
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

                    {/* General data */}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Card className="p-4">
                            <div className="flex items-center gap-2 text-xs text-content-muted">
                                <FileText size={15} className="text-violet-300" />
                                Paziente
                            </div>

                            <p className="mt-3 font-semibold text-content">
                                {invoice.patient
                                    ? `${invoice.patient.first_name} ${invoice.patient.last_name}`
                                    : 'Paziente non disponibile'}
                            </p>

                            <p className="mt-1 text-xs text-content-subtle">
                                {invoice.patient?.patient_number ?? '—'}
                            </p>
                        </Card>

                        <Card className="p-4">
                            <div className="flex items-center gap-2 text-xs text-content-muted">
                                <CalendarDays size={15} className="text-cyan-300" />
                                Date
                            </div>

                            <div className="mt-3 space-y-1">
                                <p className="text-sm text-content">
                                    Data fattura: {formatDate(invoice.issue_date)}
                                </p>

                                <p className="text-xs text-content-muted">
                                    Scadenza: {formatDate(invoice.due_date)}
                                </p>
                            </div>
                        </Card>
                    </div>

                    {/* Source quote */}
                    <Card className="p-4">
                        <p className="text-xs text-content-muted">
                            Preventivo di origine
                        </p>

                        <p className="mt-2 text-sm font-semibold text-content">
                            {invoice.quote?.quote_number ?? 'Nessun preventivo associato'}
                        </p>

                        <p className="mt-1 text-[10px] text-content-subtle">
                            Le prestazioni e gli importi sono stati copiati
                            dal preventivo al momento della creazione della fattura.
                        </p>
                    </Card>

                    {/* Items */}
                    <Card className="overflow-hidden">
                        <div className="border-b border-white/10 p-4">
                            <h3 className="text-sm font-bold text-content">
                                Prestazioni fatturate
                            </h3>

                            <p className="mt-1 text-xs text-content-muted">
                                Righe e importi registrati nella fattura.
                            </p>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[620px] text-left text-xs">
                                <thead className="bg-white/[0.035] text-content-muted">
                                    <tr>
                                        <th className="px-4 py-3 font-semibold">
                                            Descrizione
                                        </th>
                                        <th className="px-3 py-3 text-right font-semibold">
                                            Q.tà
                                        </th>
                                        <th className="px-3 py-3 text-right font-semibold">
                                            Prezzo
                                        </th>
                                        <th className="px-3 py-3 text-right font-semibold">
                                            Sconto
                                        </th>
                                        <th className="px-3 py-3 text-right font-semibold">
                                            Aliquota
                                        </th>
                                        <th className="px-4 py-3 text-right font-semibold">
                                            Totale
                                        </th>
                                    </tr>
                                </thead>

                                <tbody className="divide-y divide-white/[0.07]">
                                    {invoice.items.map((item) => (
                                        <tr key={item.id}>
                                            <td className="px-4 py-4">
                                                <p className="font-medium text-content">
                                                    {item.description}
                                                </p>

                                                {item.treatment_code && (
                                                    <p className="mt-1 text-[10px] text-content-subtle">
                                                        {item.treatment_code}
                                                    </p>
                                                )}
                                            </td>

                                            <td className="px-3 py-4 text-right text-content-muted">
                                                {item.quantity}
                                            </td>

                                            <td className="px-3 py-4 text-right text-content-muted">
                                                {formatPrice(item.unit_price, currency)}
                                            </td>

                                            <td className="px-3 py-4 text-right text-content-muted">
                                                {formatPrice(item.discount_amount, currency)}
                                            </td>

                                            <td className="px-3 py-4 text-right text-content-muted">
                                                {Number(item.tax_rate).toLocaleString('it-IT')}%
                                            </td>

                                            <td className="px-4 py-4 text-right font-semibold text-content">
                                                {formatPrice(item.line_total, currency)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>

                    {/* Totals and balance */}
                    <Card className="border border-violet-300/15 bg-gradient-to-br from-violet-400/[0.08] to-transparent p-4 sm:p-5">
                        <div className="ml-auto max-w-sm space-y-3">
                            <div className="flex justify-between gap-4 text-sm">
                                <span className="text-content-muted">
                                    Imponibile lordo
                                </span>

                                <span className="text-content">
                                    {formatPrice(invoice.subtotal, currency)}
                                </span>
                            </div>

                            <div className="flex justify-between gap-4 text-sm">
                                <span className="text-content-muted">
                                    Sconti
                                </span>

                                <span className="text-content">
                                    − {formatPrice(invoice.discount_total, currency)}
                                </span>
                            </div>

                            <div className="flex justify-between gap-4 text-sm">
                                <span className="text-content-muted">
                                    Imposte configurate
                                </span>

                                <span className="text-content">
                                    {formatPrice(invoice.tax_total, currency)}
                                </span>
                            </div>

                            <div className="border-t border-white/10 pt-3">
                                <div className="flex justify-between gap-4">
                                    <span className="text-sm font-bold text-content">
                                        Totale fattura
                                    </span>

                                    <span className="text-xl font-bold text-content">
                                        {formatPrice(invoice.total, currency)}
                                    </span>
                                </div>
                            </div>

                            <div className="flex justify-between gap-4 text-sm">
                                <span className="text-content-muted">
                                    Importo ricevuto
                                </span>

                                <span className="font-medium text-emerald-200">
                                    {formatPrice(invoice.amount_paid, currency)}
                                </span>
                            </div>

                            <div className="flex justify-between gap-4 border-t border-white/10 pt-3">
                                <span className="text-sm font-bold text-content">
                                    Residuo da incassare
                                </span>

                                <span className="text-lg font-bold text-content">
                                    {formatPrice(invoice.amount_due, currency)}
                                </span>
                            </div>
                        </div>
                    </Card>

                    {/* Issue information */}
                    {invoice.issued_at && (
                        <Card className="p-4">
                            <div className="flex items-center gap-2 text-xs text-content-muted">
                                <CheckCircle2 size={15} className="text-emerald-300" />
                                Emissione registrata
                            </div>

                            <p className="mt-2 text-sm text-content">
                                {formatDateTime(invoice.issued_at)}
                            </p>
                        </Card>
                    )}

                    {invoice.notes && (
                        <Card className="p-4">
                            <h3 className="text-sm font-bold text-content">
                                Note
                            </h3>

                            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-content-muted">
                                {invoice.notes}
                            </p>
                        </Card>
                    )}

                    {invoice.status === 'void' && (
                        <Card className="border border-rose-300/15 bg-rose-400/[0.06] p-4">
                            <h3 className="text-sm font-bold text-rose-200">
                                Fattura annullata
                            </h3>

                            <p className="mt-2 text-sm leading-6 text-content-muted">
                                {invoice.void_reason ?? 'Nessuna motivazione disponibile.'}
                            </p>

                            <p className="mt-2 text-[10px] text-content-subtle">
                                Data annullamento: {formatDateTime(invoice.voided_at)}
                            </p>
                        </Card>
                    )}

                    {showVoidForm && (
                        <Card className="space-y-3 border border-rose-300/20 bg-rose-400/[0.06] p-4">
                            <div>
                                <h3 className="text-sm font-bold text-rose-200">
                                    Annullamento fattura
                                </h3>

                                <p className="mt-1 text-xs leading-5 text-content-muted">
                                    Inserisci la motivazione. Le fatture con
                                    pagamenti registrati non possono essere
                                    annullate da questa schermata.
                                </p>
                            </div>

                            <textarea
                                rows={3}
                                minLength={5}
                                maxLength={2000}
                                required
                                value={voidReason}
                                onChange={(event) => setVoidReason(event.target.value)}
                                placeholder="Motivazione dell'annullamento..."
                                className="glass-control min-h-24 w-full resize-y rounded-xl px-3 py-2 text-sm text-content outline-none"
                            />

                            <div className="flex flex-wrap justify-end gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                        setShowVoidForm(false)
                                        setVoidReason('')
                                    }}
                                    disabled={busy}
                                >
                                    Indietro
                                </Button>

                                <Button
                                    type="button"
                                    size="sm"
                                    variant="danger"
                                    onClick={submitVoid}
                                    disabled={
                                        busy
                                        || voidReason.trim().length < 5
                                    }
                                >
                                    <XCircle size={14} />
                                    Conferma annullamento
                                </Button>
                            </div>
                        </Card>
                    )}

                    <p className="text-[10px] leading-5 text-content-subtle">
                        Documento dimostrativo: non costituisce fattura fiscale
                        certificata. La registrazione degli incassi è gestita
                        separatamente nel modulo Pagamenti.
                    </p>
                </div>

                <div className="flex flex-col gap-3 border-t border-white/10 bg-[#11152c]/95 p-4 backdrop-blur-xl sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-5">
                    <div>
                        {invoice.status === 'draft' && (
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={onEdit}
                                disabled={busy}
                            >
                                <Pencil size={15} />
                                Modifica bozza
                            </Button>
                        )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                        {canIssue && (
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => {
                                    const confirmed = window.confirm(
                                        'Vuoi emettere questa fattura? Dopo l’emissione non sarà più modificabile.',
                                    )

                                    if (confirmed) {
                                        onIssue()
                                    }
                                }}
                                disabled={busy}
                            >
                                <Send size={14} />
                                Emetti fattura
                            </Button>
                        )}

                        {canVoid && !showVoidForm && (
                            <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                onClick={() => setShowVoidForm(true)}
                                disabled={busy}
                            >
                                <XCircle size={14} />
                                Annulla fattura
                            </Button>
                        )}

                        {invoice.status === 'partially_paid' && (
                            <Badge variant="warning">
                                Gestione nel modulo Pagamenti
                            </Badge>
                        )}

                        {invoice.status === 'paid' && (
                            <Badge variant="success">
                                Pagamento completato
                            </Badge>
                        )}
                    </div>
                </div>

                <div className="flex items-center justify-between border-t border-white/[0.06] px-5 py-2 text-[10px] text-content-subtle">
                    <span>
                        {invoice.creator_name
                            ? `Creata da ${invoice.creator_name}`
                            : 'Autore non disponibile'}
                    </span>

                    {invoice.status === 'overdue' && (
                        <span className="flex items-center gap-1 text-rose-200">
                            <Clock3 size={11} />
                            Scadenza superata
                        </span>
                    )}
                </div>
            </div>
        </div>
    )
}