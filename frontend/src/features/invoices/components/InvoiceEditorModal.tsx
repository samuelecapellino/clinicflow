import { useEffect, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import {
    CalendarDays,
    FileText,
    Save,
    X,
} from 'lucide-react'

import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'

import {
    createInvoice,
    getInvoiceOptions,
    updateInvoice,
} from '../services/invoiceService'

import type {
    InvoiceDetail,
    InvoiceOptions,
    InvoicePayload,
    InvoiceUpdatePayload,
} from '../types/invoice'

interface Props {
    invoice: InvoiceDetail | null
    onClose: () => void
    onSaved: (invoice: InvoiceDetail) => void
}

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

interface InvoiceDraft {
    quote_id: string
    issue_date: string
    due_date: string
    notes: string
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        const status = error.response?.status

        const validationMessage = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()[0]

        if (status === 403) {
            return 'Non disponi dei permessi necessari per gestire le fatture.'
        }

        if (status === 404) {
            return 'Il preventivo o la fattura richiesta non è più disponibile.'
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

function localDate(date: Date): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')

    return `${year}-${month}-${day}`
}

function getInitialDraft(invoice: InvoiceDetail | null): InvoiceDraft {
    if (invoice) {
        return {
            quote_id: invoice.quote ? String(invoice.quote.id) : '',
            issue_date: invoice.issue_date ?? localDate(new Date()),
            due_date: invoice.due_date ?? '',
            notes: invoice.notes ?? '',
        }
    }

    const today = new Date()
    const dueDate = new Date(today)
    dueDate.setDate(dueDate.getDate() + 30)

    return {
        quote_id: '',
        issue_date: localDate(today),
        due_date: localDate(dueDate),
        notes: '',
    }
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

export function InvoiceEditorModal({
    invoice,
    onClose,
    onSaved,
}: Props) {
    const [draft, setDraft] = useState<InvoiceDraft>(
        () => getInitialDraft(invoice),
    )

    const [options, setOptions] = useState<InvoiceOptions>({
        quotes: [],
        currency: invoice?.currency ?? 'EUR',
    })

    const [search, setSearch] = useState('')
    const [optionsLoading, setOptionsLoading] = useState(invoice === null)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const isEditing = invoice !== null

    useEffect(() => {
        setDraft(getInitialDraft(invoice))
        setError(null)
    }, [invoice])

    /*
     * Only the creation flow loads accepted quotes.
     * Editing an existing invoice does not require invoices.create.
     */
    useEffect(() => {
        if (invoice !== null) {
            return
        }

        let active = true

        const timeout = window.setTimeout(async () => {
            setOptionsLoading(true)

            try {
                const response = await getInvoiceOptions(search)

                if (active) {
                    setOptions(response)
                    setError(null)
                }
            } catch (requestError: unknown) {
                if (active) {
                    setError(getErrorMessage(requestError))
                }
            } finally {
                if (active) {
                    setOptionsLoading(false)
                }
            }
        }, 250)

        return () => {
            active = false
            window.clearTimeout(timeout)
        }
    }, [search, invoice])

    function updateDraft<K extends keyof InvoiceDraft>(
        key: K,
        value: InvoiceDraft[K],
    ) {
        setDraft((current) => ({
            ...current,
            [key]: value,
        }))
    }

    const selectedQuote = options.quotes.find(
        (quote) => quote.id === Number(draft.quote_id),
    )

    const currency = invoice?.currency ?? options.currency

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault()

        setSaving(true)
        setError(null)

        try {
            let savedInvoice: InvoiceDetail

            if (invoice) {
                const payload: InvoiceUpdatePayload = {
                    issue_date: draft.issue_date,
                    due_date: draft.due_date || null,
                    notes: draft.notes.trim() || null,
                }

                savedInvoice = await updateInvoice(
                    invoice.id,
                    payload,
                )
            } else {
                const payload: InvoicePayload = {
                    quote_id: Number(draft.quote_id),
                    issue_date: draft.issue_date,
                    due_date: draft.due_date || null,
                    notes: draft.notes.trim() || null,
                }

                savedInvoice = await createInvoice(payload)
            }

            onSaved(savedInvoice)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSaving(false)
        }
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-md sm:p-6"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !saving) {
                    onClose()
                }
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="invoice-editor-title"
                className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#11152c] shadow-2xl shadow-black/40"
            >
                <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5 sm:p-6">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-300">
                            ClinicFlow / Amministrazione
                        </p>

                        <h2
                            id="invoice-editor-title"
                            className="mt-2 text-xl font-bold text-content sm:text-2xl"
                        >
                            {isEditing
                                ? 'Modifica fattura'
                                : 'Nuova fattura'}
                        </h2>

                        <p className="mt-1 text-xs text-content-muted">
                            {isEditing
                                ? invoice.invoice_number
                                : 'Seleziona un preventivo accettato per creare la fattura.'}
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

                <form
                    onSubmit={handleSubmit}
                    className="min-h-0 flex-1 overflow-y-auto"
                >
                    <div className="space-y-5 p-5 sm:p-6">
                        {error && (
                            <div
                                role="alert"
                                className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-4 text-sm text-rose-200"
                            >
                                {error}
                            </div>
                        )}

                        {!isEditing && (
                            <Card className="space-y-4 p-4 sm:p-5">
                                <div>
                                    <h3 className="text-sm font-bold text-content">
                                        Preventivo di origine
                                    </h3>

                                    <p className="mt-1 text-xs text-content-muted">
                                        Sono selezionabili soltanto preventivi accettati
                                        che non hanno ancora una fattura associata.
                                    </p>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-content-muted">
                                        Cerca preventivo o paziente
                                    </label>

                                    <input
                                        type="search"
                                        value={search}
                                        onChange={(event) => setSearch(event.target.value)}
                                        placeholder="Numero preventivo, nome o codice paziente..."
                                        className={inputClass}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-content-muted">
                                        Preventivo accettato *
                                    </label>

                                    <select
                                        required
                                        value={draft.quote_id}
                                        onChange={(event) => updateDraft(
                                            'quote_id',
                                            event.target.value,
                                        )}
                                        className={inputClass}
                                    >
                                        <option value="">
                                            Seleziona un preventivo
                                        </option>

                                        {options.quotes.map((quote) => (
                                            <option
                                                key={quote.id}
                                                value={quote.id}
                                            >
                                                {quote.quote_number}
                                                {' — '}
                                                {quote.patient
                                                    ? `${quote.patient.first_name} ${quote.patient.last_name}`
                                                    : 'Paziente non disponibile'}
                                                {' · '}
                                                {formatPrice(quote.total, currency)}
                                            </option>
                                        ))}
                                    </select>

                                    {optionsLoading && (
                                        <p className="text-[11px] text-content-subtle">
                                            Caricamento preventivi accettati...
                                        </p>
                                    )}

                                    {!optionsLoading && options.quotes.length === 0 && (
                                        <p className="text-[11px] text-content-subtle">
                                            Non ci sono preventivi disponibili per la fatturazione.
                                        </p>
                                    )}
                                </div>

                                {selectedQuote && (
                                    <div className="rounded-2xl border border-violet-300/15 bg-violet-300/[0.06] p-4">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <p className="text-xs font-bold text-content">
                                                {selectedQuote.quote_number}
                                            </p>

                                            <Badge variant="success">
                                                Accettato
                                            </Badge>
                                        </div>

                                        <p className="mt-2 text-sm font-medium text-content">
                                            {selectedQuote.patient
                                                ? `${selectedQuote.patient.first_name} ${selectedQuote.patient.last_name}`
                                                : 'Paziente non disponibile'}
                                        </p>

                                        <p className="mt-1 text-xs text-content-muted">
                                            {selectedQuote.patient?.patient_number ?? '—'}
                                        </p>

                                        <div className="mt-4 grid grid-cols-2 gap-3">
                                            <div>
                                                <p className="text-[10px] text-content-subtle">
                                                    Data preventivo
                                                </p>
                                                <p className="mt-1 text-xs text-content-muted">
                                                    {formatDate(selectedQuote.issue_date)}
                                                </p>
                                            </div>

                                            <div>
                                                <p className="text-[10px] text-content-subtle">
                                                    Validità
                                                </p>
                                                <p className="mt-1 text-xs text-content-muted">
                                                    {formatDate(selectedQuote.valid_until)}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="mt-4 border-t border-white/10 pt-3">
                                            <div className="flex justify-between gap-3 text-xs">
                                                <span className="text-content-muted">
                                                    Imponibile lordo
                                                </span>
                                                <span className="text-content">
                                                    {formatPrice(selectedQuote.subtotal, currency)}
                                                </span>
                                            </div>

                                            <div className="mt-2 flex justify-between gap-3 text-xs">
                                                <span className="text-content-muted">
                                                    Sconti
                                                </span>
                                                <span className="text-content">
                                                    − {formatPrice(selectedQuote.discount_total, currency)}
                                                </span>
                                            </div>

                                            <div className="mt-2 flex justify-between gap-3 text-xs">
                                                <span className="text-content-muted">
                                                    Imposte configurate
                                                </span>
                                                <span className="text-content">
                                                    {formatPrice(selectedQuote.tax_total, currency)}
                                                </span>
                                            </div>

                                            <div className="mt-3 flex justify-between gap-3 border-t border-white/10 pt-3">
                                                <span className="text-sm font-bold text-content">
                                                    Totale da fatturare
                                                </span>
                                                <span className="text-lg font-bold text-content">
                                                    {formatPrice(selectedQuote.total, currency)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </Card>
                        )}

                        {isEditing && (
                            <Card className="space-y-3 p-4 sm:p-5">
                                <div className="flex items-center justify-between gap-3">
                                    <h3 className="text-sm font-bold text-content">
                                        Preventivo di origine
                                    </h3>

                                    <Badge variant="info">
                                        Dati non modificabili
                                    </Badge>
                                </div>

                                <p className="text-sm font-semibold text-content">
                                    {invoice.quote?.quote_number ?? 'Fattura senza riferimento'}
                                </p>

                                <p className="text-xs text-content-muted">
                                    {invoice.patient
                                        ? `${invoice.patient.first_name} ${invoice.patient.last_name}`
                                        : 'Paziente non disponibile'}
                                </p>

                                <p className="text-xs text-content-muted">
                                    Totale: {formatPrice(invoice.total, currency)}
                                </p>
                            </Card>
                        )}

                        <Card className="space-y-4 p-4 sm:p-5">
                            <div>
                                <h3 className="text-sm font-bold text-content">
                                    Date della fattura
                                </h3>

                                <p className="mt-1 text-xs text-content-muted">
                                    La data di scadenza non può precedere quella di emissione.
                                </p>
                            </div>

                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="space-y-2">
                                    <label className="flex items-center gap-2 text-xs font-medium text-content-muted">
                                        <CalendarDays size={14} />
                                        Data fattura *
                                    </label>

                                    <input
                                        type="date"
                                        required
                                        value={draft.issue_date}
                                        onChange={(event) => updateDraft(
                                            'issue_date',
                                            event.target.value,
                                        )}
                                        className={inputClass}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="flex items-center gap-2 text-xs font-medium text-content-muted">
                                        <CalendarDays size={14} />
                                        Data scadenza
                                    </label>

                                    <input
                                        type="date"
                                        min={draft.issue_date}
                                        value={draft.due_date}
                                        onChange={(event) => updateDraft(
                                            'due_date',
                                            event.target.value,
                                        )}
                                        className={inputClass}
                                    />
                                </div>
                            </div>
                        </Card>

                        <Card className="space-y-3 p-4 sm:p-5">
                            <div className="flex items-center gap-2">
                                <FileText size={16} className="text-violet-300" />

                                <h3 className="text-sm font-bold text-content">
                                    Note
                                </h3>
                            </div>

                            <textarea
                                rows={4}
                                maxLength={20000}
                                value={draft.notes}
                                onChange={(event) => updateDraft(
                                    'notes',
                                    event.target.value,
                                )}
                                placeholder="Aggiungi eventuali note..."
                                className={`${inputClass} min-h-24 resize-y`}
                            />
                        </Card>

                        <p className="text-[10px] leading-5 text-content-subtle">
                            La fattura è un documento dimostrativo. Non costituisce
                            un documento fiscale certificato né sostituisce gli
                            adempimenti fiscali applicabili.
                        </p>
                    </div>

                    <div className="sticky bottom-0 flex flex-col-reverse gap-3 border-t border-white/10 bg-[#11152c]/95 p-4 backdrop-blur-xl sm:flex-row sm:justify-end sm:p-5">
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
                                || (!isEditing && (
                                    optionsLoading
                                    || !draft.quote_id
                                ))
                            }
                        >
                            <Save size={15} />

                            {saving
                                ? 'Salvataggio...'
                                : isEditing
                                    ? 'Salva modifiche'
                                    : 'Crea fattura in bozza'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    )
}