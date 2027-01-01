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
    QuoteDetail,
    QuoteStatus,
} from '../types/quote'

interface Props {
    quote: QuoteDetail
    busy: boolean
    onClose: () => void
    onEdit: () => void
    onStatusChange: (status: Exclude<QuoteStatus, 'draft'>) => void
}

const currencyFormatter = new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
})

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

export function QuoteDetailsModal({
    quote,
    busy,
    onClose,
    onEdit,
    onStatusChange,
}: Props) {
    const actions: {
        status: Exclude<QuoteStatus, 'draft'>
        label: string
        icon: typeof Send
        variant: 'primary' | 'secondary' | 'danger'
    }[] = quote.status === 'draft'
        ? [
            {
                status: 'sent',
                label: 'Segna come inviato',
                icon: Send,
                variant: 'primary',
            },
            {
                status: 'cancelled',
                label: 'Annulla',
                icon: XCircle,
                variant: 'danger',
            },
        ]
        : quote.status === 'sent'
            ? [
                {
                    status: 'accepted',
                    label: 'Accetta',
                    icon: CheckCircle2,
                    variant: 'primary',
                },
                {
                    status: 'rejected',
                    label: 'Rifiuta',
                    icon: XCircle,
                    variant: 'danger',
                },
                {
                    status: 'expired',
                    label: 'Segna come scaduto',
                    icon: Clock3,
                    variant: 'secondary',
                },
                {
                    status: 'cancelled',
                    label: 'Annulla',
                    icon: XCircle,
                    variant: 'danger',
                },
            ]
            : []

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
                aria-labelledby="quote-details-title"
                className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#11152c] shadow-2xl shadow-black/40"
            >
                <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5 sm:p-6">
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-300">
                            ClinicFlow / Amministrazione
                        </p>

                        <h2
                            id="quote-details-title"
                            className="mt-2 break-all text-xl font-bold text-content sm:text-2xl"
                        >
                            {quote.quote_number}
                        </h2>

                        <div className="mt-2">
                            <Badge variant={statusVariant(quote.status)}>
                                {statusLabel(quote.status)}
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
                    {/* General data */}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Card className="p-4">
                            <div className="flex items-center gap-2 text-xs text-content-muted">
                                <FileText size={15} className="text-violet-300" />
                                Paziente
                            </div>

                            <p className="mt-3 font-semibold text-content">
                                {quote.patient
                                    ? `${quote.patient.first_name} ${quote.patient.last_name}`
                                    : 'Paziente non disponibile'}
                            </p>

                            <p className="mt-1 text-xs text-content-subtle">
                                {quote.patient?.patient_number ?? '—'}
                            </p>
                        </Card>

                        <Card className="p-4">
                            <div className="flex items-center gap-2 text-xs text-content-muted">
                                <CalendarDays size={15} className="text-cyan-300" />
                                Date
                            </div>

                            <div className="mt-3 space-y-1">
                                <p className="text-sm text-content">
                                    Emissione: {formatDate(quote.issue_date)}
                                </p>

                                <p className="text-xs text-content-muted">
                                    Valido fino al: {formatDate(quote.valid_until)}
                                </p>
                            </div>
                        </Card>
                    </div>

                    {/* Items */}
                    <Card className="overflow-hidden">
                        <div className="border-b border-white/10 p-4">
                            <h3 className="text-sm font-bold text-content">
                                Prestazioni
                            </h3>
                            <p className="mt-1 text-xs text-content-muted">
                                Dettaglio delle voci incluse nel preventivo.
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
                                    {quote.items.map((item) => (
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
                                                {formatPrice(item.unit_price)}
                                            </td>

                                            <td className="px-3 py-4 text-right text-content-muted">
                                                {formatPrice(item.discount_amount)}
                                            </td>

                                            <td className="px-3 py-4 text-right text-content-muted">
                                                {Number(item.tax_rate).toLocaleString('it-IT')}%
                                            </td>

                                            <td className="px-4 py-4 text-right font-semibold text-content">
                                                {formatPrice(item.line_total)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>

                    {/* Totals */}
                    <Card className="border border-violet-300/15 bg-gradient-to-br from-violet-400/[0.08] to-transparent p-4 sm:p-5">
                        <div className="ml-auto max-w-sm space-y-3">
                            <div className="flex justify-between gap-4 text-sm">
                                <span className="text-content-muted">
                                    Imponibile lordo
                                </span>
                                <span className="text-content">
                                    {formatPrice(quote.subtotal)}
                                </span>
                            </div>

                            <div className="flex justify-between gap-4 text-sm">
                                <span className="text-content-muted">
                                    Sconti
                                </span>
                                <span className="text-content">
                                    − {formatPrice(quote.discount_total)}
                                </span>
                            </div>

                            <div className="flex justify-between gap-4 text-sm">
                                <span className="text-content-muted">
                                    Imposte configurate
                                </span>
                                <span className="text-content">
                                    {formatPrice(quote.tax_total)}
                                </span>
                            </div>

                            <div className="border-t border-white/10 pt-3">
                                <div className="flex items-center justify-between gap-4">
                                    <span className="font-bold text-content">
                                        Totale
                                    </span>
                                    <span className="text-2xl font-bold text-content">
                                        {formatPrice(quote.total)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </Card>

                    {quote.notes && (
                        <Card className="p-4">
                            <h3 className="text-sm font-bold text-content">
                                Note
                            </h3>

                            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-content-muted">
                                {quote.notes}
                            </p>
                        </Card>
                    )}

                    <p className="text-[10px] leading-5 text-content-subtle">
                        Preventivo dimostrativo. Non costituisce fattura né documento fiscale certificato.
                    </p>
                </div>

                <div className="flex flex-col gap-3 border-t border-white/10 bg-[#11152c]/95 p-4 backdrop-blur-xl sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-5">
                    <div>
                        {quote.status === 'draft' && (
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
                        {actions.map((action) => {
                            const Icon = action.icon

                            return (
                                <Button
                                    key={action.status}
                                    type="button"
                                    size="sm"
                                    variant={action.variant}
                                    onClick={() => onStatusChange(action.status)}
                                    disabled={busy}
                                >
                                    <Icon size={14} />
                                    {action.label}
                                </Button>
                            )
                        })}
                    </div>
                </div>
            </div>
        </div>
    )
}