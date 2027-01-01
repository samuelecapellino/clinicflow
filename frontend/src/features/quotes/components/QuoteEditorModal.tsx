import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import {
    Plus,
    Save,
    Trash2,
    X,
} from 'lucide-react'

import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'

import {
    createQuote,
    getQuoteOptions,
    updateQuote,
} from '../services/quoteService'

import type {
    QuoteDetail,
    QuoteOptions,
    QuotePayload,
} from '../types/quote'

interface Props {
    quote: QuoteDetail | null
    onClose: () => void
    onSaved: (quote: QuoteDetail) => void
}

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

interface QuoteItemDraft {
    treatment_id: string
    description: string
    quantity: string
    unit_price: string
    discount_amount: string
    tax_rate: string
}

interface QuoteDraft {
    patient_id: string
    issue_date: string
    valid_until: string
    notes: string
    items: QuoteItemDraft[]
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
            return 'Non disponi dei permessi necessari per gestire i preventivi.'
        }

        if (status === 404) {
            return 'Il paziente, il trattamento o il preventivo richiesto non è più disponibile.'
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

function getInitialDraft(quote: QuoteDetail | null): QuoteDraft {
    if (quote) {
        return {
            patient_id: String(quote.patient?.id ?? ''),
            issue_date: quote.issue_date ?? localDate(new Date()),
            valid_until: quote.valid_until ?? '',
            notes: quote.notes ?? '',
            items: quote.items.map((item) => ({
                treatment_id: item.treatment_id
                    ? String(item.treatment_id)
                    : '',
                description: item.description,
                quantity: String(item.quantity),
                unit_price: String(item.unit_price),
                discount_amount: String(item.discount_amount),
                tax_rate: String(item.tax_rate),
            })),
        }
    }

    const today = new Date()
    const validity = new Date(today)
    validity.setDate(validity.getDate() + 30)

    return {
        patient_id: '',
        issue_date: localDate(today),
        valid_until: localDate(validity),
        notes: '',
        items: [
            {
                treatment_id: '',
                description: '',
                quantity: '1',
                unit_price: '0.00',
                discount_amount: '0.00',
                tax_rate: '0.00',
            },
        ],
    }
}

function toCents(value: string): number {
    const normalized = value.trim().replace(',', '.')

    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(normalized)) {
        return 0
    }

    const [whole, fraction = ''] = normalized.split('.')

    return (
        Number(whole) * 100
        + Number(fraction.padEnd(2, '0'))
    )
}

function toBasisPoints(value: string): number {
    const normalized = value.trim().replace(',', '.')

    if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(normalized)) {
        return 0
    }

    const [whole, fraction = ''] = normalized.split('.')

    return (
        Number(whole) * 100
        + Number(fraction.padEnd(2, '0'))
    )
}

function formatCents(value: number): string {
    return currencyFormatter.format(value / 100)
}

export function QuoteEditorModal({
    quote,
    onClose,
    onSaved,
}: Props) {
    const [draft, setDraft] = useState<QuoteDraft>(
        () => getInitialDraft(quote),
    )

    const [options, setOptions] = useState<QuoteOptions>({
        patients: [],
        treatments: [],
    })

    const [patientSearch, setPatientSearch] = useState('')
    const [optionsLoading, setOptionsLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const isEditing = quote !== null

    /*
     * Initialize the form when a different quote is opened.
     */
    useEffect(() => {
        setDraft(getInitialDraft(quote))
        setError(null)
    }, [quote])

    /*
     * Load active patients and catalog treatments.
     * Patient search is debounced to avoid unnecessary requests.
     */
    useEffect(() => {
        let active = true

        const timeout = window.setTimeout(async () => {
            setOptionsLoading(true)

            try {
                const response = await getQuoteOptions(patientSearch)

                if (active) {
                    const patients = [...response.patients]

                    if (
                        quote?.patient
                        && !patients.some(
                            (patient) => patient.id === quote.patient?.id,
                        )
                    ) {
                        patients.unshift(quote.patient)
                    }

                    setOptions({
                        patients,
                        treatments: response.treatments,
                    })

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
    }, [patientSearch, quote])

    function updateDraft<K extends keyof QuoteDraft>(
        key: K,
        value: QuoteDraft[K],
    ) {
        setDraft((current) => ({
            ...current,
            [key]: value,
        }))
    }

    function updateItem(
        index: number,
        changes: Partial<QuoteItemDraft>,
    ) {
        setDraft((current) => ({
            ...current,
            items: current.items.map((item, itemIndex) => (
                itemIndex === index
                    ? { ...item, ...changes }
                    : item
            )),
        }))
    }

    function addItem() {
        setDraft((current) => ({
            ...current,
            items: [
                ...current.items,
                {
                    treatment_id: '',
                    description: '',
                    quantity: '1',
                    unit_price: '0.00',
                    discount_amount: '0.00',
                    tax_rate: '0.00',
                },
            ],
        }))
    }

    function removeItem(index: number) {
        setDraft((current) => ({
            ...current,
            items: current.items.filter(
                (_, itemIndex) => itemIndex !== index,
            ),
        }))
    }

    function selectTreatment(
        index: number,
        treatmentId: string,
    ) {
        if (!treatmentId) {
            updateItem(index, {
                treatment_id: '',
            })

            return
        }

        const treatment = options.treatments.find(
            (item) => item.id === Number(treatmentId),
        )

        if (!treatment) {
            return
        }

        updateItem(index, {
            treatment_id: String(treatment.id),
            description: treatment.name,
            unit_price: String(treatment.price),
        })
    }

    const totals = useMemo(() => {
        let subtotal = 0
        let discount = 0
        let tax = 0
        let total = 0

        for (const item of draft.items) {
            const unitPrice = toCents(item.unit_price)
            const quantity = Math.max(0, Number(item.quantity) || 0)
            const gross = unitPrice * quantity
            const lineDiscount = Math.min(
                gross,
                toCents(item.discount_amount),
            )

            const taxable = Math.max(0, gross - lineDiscount)
            const rate = Math.min(
                10000,
                toBasisPoints(item.tax_rate),
            )

            const lineTax = Math.floor(
                (taxable * rate + 5000) / 10000,
            )

            subtotal += gross
            discount += lineDiscount
            tax += lineTax
            total += taxable + lineTax
        }

        return {
            subtotal,
            discount,
            tax,
            total,
        }
    }, [draft.items])

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault()

        setSaving(true)
        setError(null)

        const payload: QuotePayload = {
            patient_id: Number(draft.patient_id),
            issue_date: draft.issue_date,
            valid_until: draft.valid_until || null,
            notes: draft.notes.trim() || null,
            items: draft.items.map((item) => ({
                treatment_id: item.treatment_id
                    ? Number(item.treatment_id)
                    : null,
                description: item.description.trim() || null,
                quantity: Number(item.quantity),
                unit_price: item.unit_price || '0.00',
                discount_amount: item.discount_amount || '0.00',
                tax_rate: item.tax_rate || '0.00',
            })),
        }

        try {
            const savedQuote = quote
                ? await updateQuote(quote.id, payload)
                : await createQuote(payload)

            onSaved(savedQuote)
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
                aria-labelledby="quote-editor-title"
                className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#11152c] shadow-2xl shadow-black/40"
            >
                <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5 sm:p-6">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-300">
                            ClinicFlow / Amministrazione
                        </p>

                        <h2
                            id="quote-editor-title"
                            className="mt-2 text-xl font-bold text-content sm:text-2xl"
                        >
                            {isEditing
                                ? 'Modifica preventivo'
                                : 'Nuovo preventivo'}
                        </h2>

                        <p className="mt-1 text-xs text-content-muted">
                            {isEditing
                                ? quote.quote_number
                                : 'Compila i dati e aggiungi le prestazioni.'}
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

                        {/* Patient and dates */}
                        <Card className="space-y-4 p-4 sm:p-5">
                            <div>
                                <h3 className="text-sm font-bold text-content">
                                    Dati del preventivo
                                </h3>
                                <p className="mt-1 text-xs text-content-muted">
                                    Seleziona il paziente e le date di validità.
                                </p>
                            </div>

                            <div className="grid gap-4 md:grid-cols-3">
                                <div className="space-y-2 md:col-span-3">
                                    <label className="text-xs font-medium text-content-muted">
                                        Cerca paziente
                                    </label>

                                    <input
                                        type="search"
                                        value={patientSearch}
                                        onChange={(event) => setPatientSearch(event.target.value)}
                                        placeholder="Nome, cognome o numero paziente..."
                                        className={inputClass}
                                    />
                                </div>

                                <div className="space-y-2 md:col-span-3">
                                    <label className="text-xs font-medium text-content-muted">
                                        Paziente *
                                    </label>

                                    <select
                                        required
                                        value={draft.patient_id}
                                        onChange={(event) => updateDraft(
                                            'patient_id',
                                            event.target.value,
                                        )}
                                        className={inputClass}
                                    >
                                        <option value="">
                                            Seleziona un paziente
                                        </option>

                                        {options.patients.map((patient) => (
                                            <option
                                                key={patient.id}
                                                value={patient.id}
                                            >
                                                {patient.patient_number}
                                                {' — '}
                                                {patient.first_name}
                                                {' '}
                                                {patient.last_name}
                                            </option>
                                        ))}
                                    </select>

                                    {optionsLoading && (
                                        <p className="text-[11px] text-content-subtle">
                                            Ricerca pazienti e prestazioni...
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-content-muted">
                                        Data emissione *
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
                                    <label className="text-xs font-medium text-content-muted">
                                        Valido fino al
                                    </label>

                                    <input
                                        type="date"
                                        min={draft.issue_date}
                                        value={draft.valid_until}
                                        onChange={(event) => updateDraft(
                                            'valid_until',
                                            event.target.value,
                                        )}
                                        className={inputClass}
                                    />
                                </div>

                                <div className="flex items-end">
                                    <Badge variant="info">
                                        {isEditing ? 'Bozza modificabile' : 'Nuova bozza'}
                                    </Badge>
                                </div>
                            </div>
                        </Card>

                        {/* Items */}
                        <Card className="space-y-4 p-4 sm:p-5">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <h3 className="text-sm font-bold text-content">
                                        Prestazioni e importi
                                    </h3>
                                    <p className="mt-1 text-xs text-content-muted">
                                        Scegli una prestazione oppure inserisci una voce personalizzata.
                                    </p>
                                </div>

                                <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    onClick={addItem}
                                >
                                    <Plus size={15} />
                                    Aggiungi voce
                                </Button>
                            </div>

                            <div className="space-y-4">
                                {draft.items.map((item, index) => (
                                    <div
                                        key={index}
                                        className="rounded-2xl border border-white/10 bg-white/[0.025] p-4"
                                    >
                                        <div className="mb-4 flex items-center justify-between gap-3">
                                            <p className="text-xs font-bold text-content">
                                                Voce {index + 1}
                                            </p>

                                            <Button
                                                type="button"
                                                variant="danger"
                                                size="sm"
                                                onClick={() => removeItem(index)}
                                                disabled={draft.items.length === 1}
                                                aria-label={`Rimuovi voce ${index + 1}`}
                                            >
                                                <Trash2 size={14} />
                                                Rimuovi
                                            </Button>
                                        </div>

                                        <div className="grid gap-4 md:grid-cols-2">
                                            <div className="space-y-2 md:col-span-2">
                                                <label className="text-xs font-medium text-content-muted">
                                                    Prestazione da catalogo
                                                </label>

                                                <select
                                                    value={item.treatment_id}
                                                    onChange={(event) => selectTreatment(
                                                        index,
                                                        event.target.value,
                                                    )}
                                                    className={inputClass}
                                                >
                                                    <option value="">
                                                        Voce personalizzata
                                                    </option>

                                                    {options.treatments.map((treatment) => (
                                                        <option
                                                            key={treatment.id}
                                                            value={treatment.id}
                                                        >
                                                            {treatment.code}
                                                            {' — '}
                                                            {treatment.name}
                                                            {' · '}
                                                            {currencyFormatter.format(Number(treatment.price))}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div className="space-y-2 md:col-span-2">
                                                <label className="text-xs font-medium text-content-muted">
                                                    Descrizione *
                                                </label>

                                                <input
                                                    type="text"
                                                    required={!item.treatment_id}
                                                    maxLength={255}
                                                    value={item.description}
                                                    onChange={(event) => updateItem(
                                                        index,
                                                        { description: event.target.value },
                                                    )}
                                                    placeholder="Descrizione della prestazione"
                                                    className={inputClass}
                                                />
                                            </div>

                                            <div className="space-y-2">
                                                <label className="text-xs font-medium text-content-muted">
                                                    Quantità *
                                                </label>

                                                <input
                                                    type="number"
                                                    min="1"
                                                    max="65535"
                                                    step="1"
                                                    required
                                                    value={item.quantity}
                                                    onChange={(event) => updateItem(
                                                        index,
                                                        { quantity: event.target.value },
                                                    )}
                                                    className={inputClass}
                                                />
                                            </div>

                                            <div className="space-y-2">
                                                <label className="text-xs font-medium text-content-muted">
                                                    Prezzo unitario (€) *
                                                </label>

                                                <input
                                                    type="number"
                                                    min="0"
                                                    max="9999999999.99"
                                                    step="0.01"
                                                    required={!item.treatment_id}
                                                    value={item.unit_price}
                                                    onChange={(event) => updateItem(
                                                        index,
                                                        { unit_price: event.target.value },
                                                    )}
                                                    readOnly={Boolean(item.treatment_id)}
                                                    className={`${inputClass} ${item.treatment_id ? 'opacity-70' : ''}`}
                                                />

                                                {item.treatment_id && (
                                                    <p className="text-[10px] text-content-subtle">
                                                        Prezzo collegato al catalogo dello studio.
                                                    </p>
                                                )}
                                            </div>

                                            <div className="space-y-2">
                                                <label className="text-xs font-medium text-content-muted">
                                                    Sconto sulla riga (€)
                                                </label>

                                                <input
                                                    type="number"
                                                    min="0"
                                                    max="9999999999.99"
                                                    step="0.01"
                                                    value={item.discount_amount}
                                                    onChange={(event) => updateItem(
                                                        index,
                                                        { discount_amount: event.target.value },
                                                    )}
                                                    className={inputClass}
                                                />
                                            </div>

                                            <div className="space-y-2">
                                                <label className="text-xs font-medium text-content-muted">
                                                    Aliquota configurata (%)
                                                </label>

                                                <input
                                                    type="number"
                                                    min="0"
                                                    max="100"
                                                    step="0.01"
                                                    value={item.tax_rate}
                                                    onChange={(event) => updateItem(
                                                        index,
                                                        { tax_rate: event.target.value },
                                                    )}
                                                    className={inputClass}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Card>

                        {/* Notes */}
                        <Card className="space-y-3 p-4 sm:p-5">
                            <div>
                                <h3 className="text-sm font-bold text-content">
                                    Note
                                </h3>
                                <p className="mt-1 text-xs text-content-muted">
                                    Informazioni aggiuntive per il preventivo.
                                </p>
                            </div>

                            <textarea
                                rows={3}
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

                        {/* Totals */}
                        <Card className="border border-violet-300/20 bg-gradient-to-br from-violet-400/[0.09] via-transparent to-cyan-400/[0.06] p-4 sm:p-5">
                            <div className="mb-4 flex items-center justify-between">
                                <h3 className="text-sm font-bold text-content">
                                    Riepilogo economico
                                </h3>
                                <Badge variant="info">
                                    Anteprima
                                </Badge>
                            </div>

                            <div className="ml-auto max-w-sm space-y-3">
                                <div className="flex justify-between gap-4 text-sm">
                                    <span className="text-content-muted">
                                        Imponibile lordo
                                    </span>
                                    <span className="font-medium text-content">
                                        {formatCents(totals.subtotal)}
                                    </span>
                                </div>

                                <div className="flex justify-between gap-4 text-sm">
                                    <span className="text-content-muted">
                                        Sconti
                                    </span>
                                    <span className="font-medium text-content">
                                        − {formatCents(totals.discount)}
                                    </span>
                                </div>

                                <div className="flex justify-between gap-4 text-sm">
                                    <span className="text-content-muted">
                                        Imposte configurate
                                    </span>
                                    <span className="font-medium text-content">
                                        {formatCents(totals.tax)}
                                    </span>
                                </div>

                                <div className="border-t border-white/10 pt-3">
                                    <div className="flex items-center justify-between gap-4">
                                        <span className="text-sm font-bold text-content">
                                            Totale preventivo
                                        </span>
                                        <span className="text-2xl font-bold text-content">
                                            {formatCents(totals.total)}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <p className="mt-4 text-[10px] leading-5 text-content-subtle">
                                Importi e aliquote sono configurabili a fini dimostrativi.
                                Il riepilogo definitivo viene calcolato e verificato dal server.
                                Questa funzione non produce documenti fiscali certificati.
                            </p>
                        </Card>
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
                            disabled={saving || optionsLoading}
                        >
                            <Save size={15} />
                            {saving
                                ? 'Salvataggio...'
                                : isEditing
                                    ? 'Salva modifiche'
                                    : 'Crea preventivo'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    )
}