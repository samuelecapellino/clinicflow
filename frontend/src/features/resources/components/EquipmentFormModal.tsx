import { useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { Monitor, X } from 'lucide-react'

import type {
    Equipment,
    EquipmentPayload,
    Room,
} from '../types/resources'

import {
    createEquipment,
    updateEquipment,
} from '../services/resourceService'

interface EquipmentFormModalProps {
    equipment?: Equipment | null
    rooms: Room[]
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
            ?? 'Non è stato possibile salvare l’attrezzatura.'
        )
    }

    return 'Si è verificato un errore imprevisto.'
}

export function EquipmentFormModal({
    equipment,
    rooms,
    onClose,
    onSaved,
}: EquipmentFormModalProps) {
    const [code, setCode] = useState(equipment?.code ?? '')
    const [name, setName] = useState(equipment?.name ?? '')
    const [category, setCategory] = useState(
        equipment?.category ?? '',
    )
    const [roomId, setRoomId] = useState(
        equipment?.room_id ? String(equipment.room_id) : '',
    )
    const [brand, setBrand] = useState(equipment?.brand ?? '')
    const [model, setModel] = useState(equipment?.model ?? '')
    const [serialNumber, setSerialNumber] = useState(
        equipment?.serial_number ?? '',
    )
    const [purchaseDate, setPurchaseDate] = useState(
        equipment?.purchase_date ?? '',
    )
    const [warrantyUntil, setWarrantyUntil] = useState(
        equipment?.warranty_until ?? '',
    )
    const [description, setDescription] = useState(
        equipment?.description ?? '',
    )

    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError(null)

        const payload: EquipmentPayload = {
            code: code.trim().toUpperCase(),
            name: name.trim(),
            category: category.trim(),
            room_id: roomId ? Number(roomId) : null,
            brand: brand.trim() || null,
            model: model.trim() || null,
            serial_number: serialNumber.trim() || null,
            purchase_date: purchaseDate || null,
            warranty_until: warrantyUntil || null,
            description: description.trim() || null,
        }

        setSubmitting(true)

        try {
            if (equipment) {
                await updateEquipment(equipment.id, payload)
            } else {
                await createEquipment(payload)
            }

            onSaved()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSubmitting(false)
        }
    }

    const activeRooms = rooms.filter((room) => room.is_active)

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
            <div className="glass-panel my-auto w-full max-w-2xl overflow-hidden rounded-3xl shadow-2xl shadow-black/40">
                <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-cyan-400/15 via-transparent to-violet-400/10 px-5 py-5 sm:px-7">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-300/25 bg-cyan-400/15 text-cyan-200">
                            <Monitor size={21} />
                        </div>

                        <div>
                            <h2 className="text-lg font-bold text-content">
                                {equipment
                                    ? 'Modifica attrezzatura'
                                    : 'Nuova attrezzatura'}
                            </h2>

                            <p className="mt-1 text-xs text-content-subtle">
                                Registra una risorsa condivisa dello studio.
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
                    <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5 sm:p-7">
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
                                    placeholder="Es. EQ-001"
                                    className={inputClass}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Nome *
                                </span>

                                <input
                                    value={name}
                                    onChange={(event) => setName(event.target.value)}
                                    maxLength={180}
                                    required
                                    placeholder="Es. Autoclave"
                                    className={inputClass}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Categoria *
                                </span>

                                <input
                                    value={category}
                                    onChange={(event) => setCategory(event.target.value)}
                                    maxLength={100}
                                    required
                                    placeholder="Es. Sterilizzazione"
                                    className={inputClass}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Sala assegnata
                                </span>

                                <select
                                    value={roomId}
                                    onChange={(event) => setRoomId(event.target.value)}
                                    className={inputClass}
                                >
                                    <option value="">
                                        Nessuna sala dedicata
                                    </option>

                                    {activeRooms.map((room) => (
                                        <option
                                            key={room.id}
                                            value={room.id}
                                        >
                                            {room.name} · {room.code}
                                        </option>
                                    ))}
                                </select>

                                {rooms.length > 0 && activeRooms.length === 0 && (
                                    <p className="mt-1.5 text-xs text-amber-200">
                                        Non ci sono sale attive disponibili.
                                    </p>
                                )}
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Marca
                                </span>

                                <input
                                    value={brand}
                                    onChange={(event) => setBrand(event.target.value)}
                                    maxLength={120}
                                    className={inputClass}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Modello
                                </span>

                                <input
                                    value={model}
                                    onChange={(event) => setModel(event.target.value)}
                                    maxLength={120}
                                    className={inputClass}
                                />
                            </label>

                            <label className="block sm:col-span-2">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Numero di serie
                                </span>

                                <input
                                    value={serialNumber}
                                    onChange={(event) => setSerialNumber(event.target.value)}
                                    maxLength={120}
                                    className={inputClass}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Data di acquisto
                                </span>

                                <input
                                    type="date"
                                    value={purchaseDate}
                                    onChange={(event) => setPurchaseDate(event.target.value)}
                                    className={inputClass}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Scadenza garanzia
                                </span>

                                <input
                                    type="date"
                                    value={warrantyUntil}
                                    onChange={(event) => setWarrantyUntil(event.target.value)}
                                    className={inputClass}
                                />
                            </label>
                        </div>

                        <label className="block">
                            <span className="mb-2 block text-sm font-semibold text-content">
                                Descrizione
                            </span>

                            <textarea
                                value={description}
                                onChange={(event) => setDescription(event.target.value)}
                                maxLength={5000}
                                rows={3}
                                className={`${inputClass} min-h-24 resize-y`}
                            />
                        </label>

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
                            className="min-h-11 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-950/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {submitting
                                ? 'Salvataggio...'
                                : equipment
                                    ? 'Salva modifiche'
                                    : 'Registra attrezzatura'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}