import { useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { Package, X } from 'lucide-react'

import type {
    InventoryCategory,
    InventoryItem,
    InventoryItemPayload,
} from '../types/inventory'

import {
    createInventoryItem,
    updateInventoryItem,
} from '../services/inventoryService'

interface Props {
    item?: InventoryItem | null
    categories: InventoryCategory[]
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

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        const validationMessages = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()

        return (
            validationMessages[0]
            ?? error.response?.data?.message
            ?? 'Non è stato possibile salvare il prodotto.'
        )
    }

    return 'Si è verificato un errore imprevisto.'
}

function numberValue(value: string): number | null {
    if (value.trim() === '') {
        return null
    }

    const parsed = Number(value)

    return Number.isFinite(parsed) ? parsed : null
}

export function InventoryItemFormModal({
    item,
    categories,
    onClose,
    onSaved,
}: Props) {
    const [categoryId, setCategoryId] = useState(
        item?.category_id ? String(item.category_id) : '',
    )
    const [code, setCode] = useState(item?.code ?? '')
    const [name, setName] = useState(item?.name ?? '')
    const [description, setDescription] = useState(
        item?.description ?? '',
    )
    const [unit, setUnit] = useState(item?.unit ?? 'unit')
    const [minimumStock, setMinimumStock] = useState(
        String(item?.minimum_stock ?? '0'),
    )
    const [unitCost, setUnitCost] = useState(
        String(item?.unit_cost ?? '0'),
    )
    const [initialStock, setInitialStock] = useState('0')
    const [supplierName, setSupplierName] = useState(
        item?.supplier_name ?? '',
    )
    const [supplierReference, setSupplierReference] = useState(
        item?.supplier_reference ?? '',
    )
    const [expirationDate, setExpirationDate] = useState(
        item?.expiration_date ?? '',
    )
    const [batchNumber, setBatchNumber] = useState(
        item?.batch_number ?? '',
    )

    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const isEditing = Boolean(item)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError(null)

        const parsedMinimumStock = numberValue(minimumStock)
        const parsedUnitCost = numberValue(unitCost)
        const parsedInitialStock = numberValue(initialStock)

        if (
            parsedMinimumStock === null
            || parsedMinimumStock < 0
            || !Number.isInteger(parsedMinimumStock * 1000)
        ) {
            setError('Inserisci una soglia minima valida, con massimo tre decimali.')
            return
        }

        if (
            parsedUnitCost === null
            || parsedUnitCost < 0
            || !Number.isInteger(parsedUnitCost * 100)
        ) {
            setError('Inserisci un prezzo di acquisto valido, con massimo due decimali.')
            return
        }

        if (
            !isEditing
            && (
                parsedInitialStock === null
                || parsedInitialStock < 0
                || !Number.isInteger(parsedInitialStock * 1000)
            )
        ) {
            setError('Inserisci una giacenza iniziale valida, con massimo tre decimali.')
            return
        }

        const payload: InventoryItemPayload = {
            category_id: categoryId ? Number(categoryId) : null,
            code: code.trim().toUpperCase(),
            name: name.trim(),
            description: description.trim() || null,
            unit: unit.trim(),
            minimum_stock: parsedMinimumStock,
            unit_cost: parsedUnitCost,
            supplier_name: supplierName.trim() || null,
            supplier_reference: supplierReference.trim() || null,
            expiration_date: expirationDate || null,
            batch_number: batchNumber.trim() || null,
        }

        if (!payload.code || !payload.name || !payload.unit) {
            setError('Compila codice, nome e unità di misura.')
            return
        }

        if (!isEditing) {
            payload.initial_stock = parsedInitialStock ?? 0
        }

        setSubmitting(true)

        try {
            if (item) {
                await updateInventoryItem(item.id, payload)
            } else {
                await createInventoryItem(payload)
            }

            onSaved()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSubmitting(false)
        }
    }

    const activeCategories = categories.filter(
        (category) =>
            category.is_active
            || category.id === item?.category_id,
    )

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
            <div className="glass-panel my-auto w-full max-w-3xl overflow-hidden rounded-3xl shadow-2xl shadow-black/40">
                <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-cyan-400/15 via-transparent to-violet-400/10 px-5 py-5 sm:px-7">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-300/25 bg-cyan-400/15 text-cyan-200">
                            <Package size={21} />
                        </div>

                        <div>
                            <h2 className="text-lg font-bold text-content">
                                {item ? 'Modifica prodotto' : 'Nuovo prodotto'}
                            </h2>
                            <p className="mt-1 text-xs text-content-subtle">
                                Gestisci anagrafica, fornitore e parametri di scorta.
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
                    <div className="max-h-[70vh] space-y-5 overflow-y-auto p-5 sm:p-7">
                        <div>
                            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-cyan-200">
                                Dati del prodotto
                            </p>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Codice *
                                    </span>
                                    <input
                                        value={code}
                                        onChange={(event) => setCode(event.target.value)}
                                        maxLength={80}
                                        required
                                        placeholder="Es. GLV-001"
                                        className={inputClass}
                                    />
                                </label>

                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Nome prodotto *
                                    </span>
                                    <input
                                        value={name}
                                        onChange={(event) => setName(event.target.value)}
                                        maxLength={180}
                                        required
                                        placeholder="Es. Guanti monouso"
                                        className={inputClass}
                                    />
                                </label>

                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Categoria
                                    </span>
                                    <select
                                        value={categoryId}
                                        onChange={(event) => setCategoryId(event.target.value)}
                                        className={inputClass}
                                    >
                                        <option value="">Senza categoria</option>
                                        {activeCategories.map((category) => (
                                            <option
                                                key={category.id}
                                                value={category.id}
                                            >
                                                {category.name}
                                                {!category.is_active ? ' · Disattivata' : ''}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Unità di misura *
                                    </span>
                                    <select
                                        value={unit}
                                        onChange={(event) => setUnit(event.target.value)}
                                        required
                                        className={inputClass}
                                    >
                                        <option value="unit">Unità</option>
                                        <option value="box">Confezione</option>
                                        <option value="pack">Pacco</option>
                                        <option value="piece">Pezzo</option>
                                        <option value="pair">Paio</option>
                                        <option value="bottle">Flacone</option>
                                        <option value="ml">Millilitri</option>
                                        <option value="g">Grammi</option>
                                        <option value="kg">Chilogrammi</option>
                                        <option value="l">Litri</option>
                                        <option value="roll">Rotolo</option>
                                    </select>
                                </label>

                                <label className="block sm:col-span-2">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Descrizione
                                    </span>
                                    <textarea
                                        value={description}
                                        onChange={(event) => setDescription(event.target.value)}
                                        rows={2}
                                        className={`${inputClass} min-h-20 resize-y`}
                                    />
                                </label>
                            </div>
                        </div>

                        <div className="border-t border-white/10 pt-5">
                            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-violet-200">
                                Scorte e acquisto
                            </p>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                {!isEditing && (
                                    <label className="block">
                                        <span className="mb-2 block text-sm font-semibold text-content">
                                            Giacenza iniziale
                                        </span>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.001"
                                            value={initialStock}
                                            onChange={(event) => setInitialStock(event.target.value)}
                                            className={inputClass}
                                        />
                                        <span className="mt-1 block text-[11px] text-content-subtle">
                                            Verrà registrata come movimento iniziale.
                                        </span>
                                    </label>
                                )}

                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Scorta minima *
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.001"
                                        value={minimumStock}
                                        onChange={(event) => setMinimumStock(event.target.value)}
                                        required
                                        className={inputClass}
                                    />
                                </label>

                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Prezzo di acquisto unitario (€) *
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={unitCost}
                                        onChange={(event) => setUnitCost(event.target.value)}
                                        required
                                        className={inputClass}
                                    />
                                </label>

                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Fornitore
                                    </span>
                                    <input
                                        value={supplierName}
                                        onChange={(event) => setSupplierName(event.target.value)}
                                        maxLength={180}
                                        placeholder="Es. Dental Supply"
                                        className={inputClass}
                                    />
                                </label>

                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Riferimento fornitore
                                    </span>
                                    <input
                                        value={supplierReference}
                                        onChange={(event) => setSupplierReference(event.target.value)}
                                        maxLength={100}
                                        placeholder="Codice o riferimento"
                                        className={inputClass}
                                    />
                                </label>
                            </div>
                        </div>

                        <div className="border-t border-white/10 pt-5">
                            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-amber-200">
                                Lotto e scadenza
                            </p>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Numero lotto
                                    </span>
                                    <input
                                        value={batchNumber}
                                        onChange={(event) => setBatchNumber(event.target.value)}
                                        maxLength={100}
                                        className={inputClass}
                                    />
                                </label>

                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Data di scadenza
                                    </span>
                                    <input
                                        type="date"
                                        value={expirationDate}
                                        onChange={(event) => setExpirationDate(event.target.value)}
                                        className={inputClass}
                                    />
                                </label>
                            </div>
                        </div>

                        {isEditing && (
                            <p className="rounded-xl border border-cyan-300/15 bg-cyan-400/[0.05] p-3 text-xs leading-5 text-cyan-100/80">
                                La giacenza attuale non si modifica da questa schermata.
                                Per aggiornarla, registra un carico, uno scarico o una rettifica.
                            </p>
                        )}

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
                            {submitting
                                ? 'Salvataggio...'
                                : item
                                    ? 'Salva modifiche'
                                    : 'Registra prodotto'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}