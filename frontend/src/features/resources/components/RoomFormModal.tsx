import { useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { DoorOpen, X } from 'lucide-react'

import type { Room, RoomPayload } from '../types/resources'
import { createRoom, updateRoom } from '../services/resourceService'

interface RoomFormModalProps {
    room?: Room | null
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
            ?? 'Non è stato possibile salvare la sala.'
        )
    }

    return 'Si è verificato un errore imprevisto.'
}

export function RoomFormModal({
    room,
    onClose,
    onSaved,
}: RoomFormModalProps) {
    const [name, setName] = useState(room?.name ?? '')
    const [code, setCode] = useState(room?.code ?? '')
    const [type, setType] = useState(room?.type ?? '')
    const [floor, setFloor] = useState(room?.floor ?? '')
    const [capacity, setCapacity] = useState(
        String(room?.capacity ?? 1),
    )
    const [description, setDescription] = useState(
        room?.description ?? '',
    )

    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError(null)

        const parsedCapacity = Number(capacity)

        if (
            !Number.isInteger(parsedCapacity)
            || parsedCapacity < 1
            || parsedCapacity > 65535
        ) {
            setError('La capacità deve essere un numero intero maggiore di zero.')
            return
        }

        const payload: RoomPayload = {
            name: name.trim(),
            code: code.trim().toUpperCase(),
            type: type.trim() || null,
            floor: floor.trim() || null,
            capacity: parsedCapacity,
            description: description.trim() || null,
        }

        setSubmitting(true)

        try {
            if (room) {
                await updateRoom(room.id, payload)
            } else {
                await createRoom(payload)
            }

            onSaved()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSubmitting(false)
        }
    }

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
                <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-violet-400/15 via-transparent to-cyan-400/10 px-5 py-5 sm:px-7">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-300/25 bg-violet-400/15 text-violet-200">
                            <DoorOpen size={21} />
                        </div>

                        <div>
                            <h2 className="text-lg font-bold text-content">
                                {room ? 'Modifica sala' : 'Nuova sala'}
                            </h2>

                            <p className="mt-1 text-xs text-content-subtle">
                                Configura i dati della sala operativa.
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
                            <label className="block sm:col-span-2">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Nome sala *
                                </span>

                                <input
                                    value={name}
                                    onChange={(event) => setName(event.target.value)}
                                    maxLength={100}
                                    required
                                    placeholder="Es. Sala operativa 1"
                                    className={inputClass}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Codice *
                                </span>

                                <input
                                    value={code}
                                    onChange={(event) => setCode(event.target.value)}
                                    maxLength={30}
                                    required
                                    placeholder="Es. SALA-01"
                                    className={inputClass}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Tipologia
                                </span>

                                <input
                                    value={type}
                                    onChange={(event) => setType(event.target.value)}
                                    maxLength={100}
                                    placeholder="Es. Odontoiatria"
                                    className={inputClass}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Piano
                                </span>

                                <input
                                    value={floor}
                                    onChange={(event) => setFloor(event.target.value)}
                                    maxLength={50}
                                    placeholder="Es. Piano terra"
                                    className={inputClass}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Capacità *
                                </span>

                                <input
                                    type="number"
                                    min={1}
                                    max={65535}
                                    step={1}
                                    value={capacity}
                                    onChange={(event) => setCapacity(event.target.value)}
                                    required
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
                                placeholder="Informazioni aggiuntive sulla sala..."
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
                                : room
                                    ? 'Salva modifiche'
                                    : 'Crea sala'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}