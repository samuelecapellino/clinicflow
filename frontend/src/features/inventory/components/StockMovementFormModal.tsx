import { useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { ArrowDownUp, X } from 'lucide-react'

import type {
    InventoryItem,
    NewStockMovementType,
    StockMovementPayload,
} from '../types/inventory'

import { createStockMovement } from '../services/inventoryService'

interface Props {
    item: InventoryItem
    onClose: () => void
    onSaved: () => void
}

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

const movementLabels: Record<NewStockMovementType, string> = {
    purchase: 'Carico da acquisto',
    usage: 'Scarico per utilizzo',
    return: 'Reso',
    adjustment_in: 'Rettifica positiva',
    adjustment_out: 'Rettifica negativa',
}

function getLocalDateTime(): string {
    const date = new Date()
    const offset = date.getTimezoneOffset()
    const localDate = new Date(date.getTime() - offset * 60_000)

    return localDate.toISOString().slice(0, 16)
}

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        const validationMessages = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()

        return (
            validationMessages[0]
            ?? error.response?.data?.message
            ?? 'Non è stato possibile registrare il movimento.'
        )
    }

    return 'Si è verificato un errore imprevisto.'
}

export function StockMovementFormModal({
    item,
    onClose,
    onSaved,
}: Props) {
    const [type, setType] = useState<NewStockMovementType>('purchase')
    const [quantity, setQuantity] = useState('')
    const [unitCost, setUnitCost] = useState(String(item.unit_cost))
    const [reference, setReference] = useState('')
    const [notes, setNotes] = useState('')
    const [occurredAt, setOccurredAt] = useState(getLocalDateTime())
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError(null)

        const parsedQuantity = Number(quantity)
        const parsedUnitCost = unitCost.trim() === ''
            ? null
            : Number(unitCost)

        if (
            !Number.isFinite(parsedQuantity)
            || parsedQuantity <= 0
            || !Number.isInteger(parsedQuantity * 1000)
        ) {
            setError('Inserisci una quantità valida, con massimo tre decimali.')
            return
        }

        if (
            parsedUnitCost !== null
            && (
                !Number.isFinite(parsedUnitCost)
                || parsedUnitCost < 0
                || !Number.isInteger(parsedUnitCost * 100)
            )
        ) {
            setError('Inserisci un costo valido, con massimo due decimali.')
            return
        }

        if (!occurredAt) {
            setError('Indica la data del movimento.')
            return
        }

        const payload: StockMovementPayload = {
            type,
            quantity: parsedQuantity,
            unit_cost: type === 'purchase' ? parsedUnitCost : null,
            reference: reference.trim() || null,
            notes: notes.trim() || null,
            occurred_at: `${occurredAt.replace('T', ' ')}:00`,
        }

        setSubmitting(true)

        try {
            await createStockMovement(item.id, payload)
            onSaved()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSubmitting(false)
        }
    }

    const currentStock = Number(item.current_stock)

    const isSubtractive = [
        'usage',
        'adjustment_out',
    ].includes(type)

    return (
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-3 backdrop-blur-md sm:p-6"
            onMouseDown={(event) => {
                if (
                    event.target === event.currentTarget
                    && !submitting
                ) {
                    onClose()
                }
            }}
        >
            <div className="glass-panel my-auto w-full max-w-xl overflow-hidden rounded-3xl shadow-2xl shadow-black/40">
                <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-emerald-400/15 via-transparent to-cyan-400/10 px-5 py-5 sm:px-7">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-300/25 bg-emerald-400/15 text-emerald-200">
                            <ArrowDownUp size={21} />
                        </div>

                        <div>
                            <h2 className="text-lg font-bold text-content">
                                Registra movimento
                            </h2>
                            <p className="mt-1 text-xs text-content-subtle">
                                {item.name} · {item.code}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        aria-label="Chiudi finestra"
                        className="rounded-xl border border-white/10 p-2 text-content-muted transition hover:bg-white/10 hover:text-white"
                    >
                        <X size={19} />
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="space-y-4 p-5 sm:p-7">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="rounded-xl border border-white/10 bg-white/[0.035] p-3">
                                <p className="text-[10px] uppercase tracking-wide text-content-subtle">
                                    Giacenza attuale
                                </p>
                                <p className="mt-1 text-lg font-bold tabular-nums text-content">
                                    {currentStock.toLocaleString('it-IT', {
                                        minimumFractionDigits: 0,
                                        maximumFractionDigits: 3,
                                    })}
                                    <span className="ml-1 text-xs font-medium text-content-muted">
                                        {item.unit}
                                    </span>
                                </p>
                            </div>

                            <div className="rounded-xl border border-white/10 bg-white/[0.035] p-3">
                                <p className="text-[10px] uppercase tracking-wide text-content-subtle">
                                    Scorta minima
                                </p>
                                <p className="mt-1 text-lg font-bold tabular-nums text-content">
                                    {Number(item.minimum_stock).toLocaleString('it-IT', {
                                        maximumFractionDigits: 3,
                                    })}
                                    <span className="ml-1 text-xs font-medium text-content-muted">
                                        {item.unit}
                                    </span>
                                </p>
                            </div>
                        </div>

                        <label className="block">
                            <span className="mb-2 block text-sm font-semibold text-content">
                                Tipo di movimento *
                            </span>
                            <select
                                value={type}
                                onChange={(event) => setType(
                                    event.target.value as NewStockMovementType,
                                )}
                                className={inputClass}
                            >
                                {Object.entries(movementLabels).map(([value, label]) => (
                                    <option key={value} value={value}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Quantità *
                                </span>
                                <input
                                    type="number"
                                    min="0.001"
                                    step="0.001"
                                    value={quantity}
                                    onChange={(event) => setQuantity(event.target.value)}
                                    required
                                    placeholder="0.000"
                                    className={inputClass}
                                />
                            </label>

                            {type === 'purchase' && (
                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Costo unitario (€)
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={unitCost}
                                        onChange={(event) => setUnitCost(event.target.value)}
                                        className={inputClass}
                                    />
                                </label>
                            )}

                            <label className="block sm:col-span-2">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Riferimento
                                </span>
                                <input
                                    value={reference}
                                    onChange={(event) => setReference(event.target.value)}
                                    maxLength={120}
                                    placeholder="Es. Numero ordine o documento"
                                    className={inputClass}
                                />
                            </label>

                            <label className="block sm:col-span-2">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Data e ora *
                                </span>
                                <input
                                    type="datetime-local"
                                    value={occurredAt}
                                    onChange={(event) => setOccurredAt(event.target.value)}
                                    required
                                    className={inputClass}
                                />
                            </label>
                        </div>

                        <label className="block">
                            <span className="mb-2 block text-sm font-semibold text-content">
                                Note
                            </span>
                            <textarea
                                value={notes}
                                onChange={(event) => setNotes(event.target.value)}
                                maxLength={5000}
                                rows={3}
                                className={`${inputClass} min-h-24 resize-y`}
                            />
                        </label>

                        <div className={`rounded-xl border p-3 ${
                            isSubtractive
                                ? 'border-amber-300/15 bg-amber-400/[0.05]'
                                : 'border-emerald-300/15 bg-emerald-400/[0.05]'
                        }`}>
                            <p className={`text-xs leading-5 ${
                                isSubtractive ? 'text-amber-100/80' : 'text-emerald-100/80'
                            }`}>
                                {isSubtractive
                                    ? 'Questo movimento ridurrà la giacenza. Il sistema impedirà di scendere sotto zero.'
                                    : 'Questo movimento incrementerà la giacenza del prodotto.'}
                            </p>
                        </div>

                        {error && (
                            <div className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-3">
                                <p className="text-sm leading-6 text-rose-200">
                                    {error}
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col-reverse gap-3 border-t border-white/10 bg-white/[0.025] p-5 sm:flex-row sm:justify-end sm:px-7">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="min-h-11 rounded-xl border border-white/10 px-5 py-2 text-xs font-semibold text-content-muted transition hover:bg-white/10 hover:text-content"
                        >
                            Annulla
                        </button>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="min-h-11 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-950/20 transition hover:brightness-110 disabled:opacity-50"
                        >
                            {submitting ? 'Registrazione...' : 'Registra movimento'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}