import { useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { FolderOpen, X } from 'lucide-react'

import type {
    InventoryCategory,
    InventoryCategoryPayload,
} from '../types/inventory'

import {
    createInventoryCategory,
    updateInventoryCategory,
} from '../services/inventoryService'

interface Props {
    category?: InventoryCategory | null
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
            ?? 'Non è stato possibile salvare la categoria.'
        )
    }

    return 'Si è verificato un errore imprevisto.'
}

export function InventoryCategoryFormModal({
    category,
    onClose,
    onSaved,
}: Props) {
    const [name, setName] = useState(category?.name ?? '')
    const [description, setDescription] = useState(
        category?.description ?? '',
    )
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError(null)

        const payload: InventoryCategoryPayload = {
            name: name.trim(),
            description: description.trim() || null,
        }

        if (!payload.name) {
            setError('Inserisci il nome della categoria.')
            return
        }

        setSubmitting(true)

        try {
            if (category) {
                await updateInventoryCategory(category.id, payload)
            } else {
                await createInventoryCategory(payload)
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
                <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-violet-400/15 via-transparent to-fuchsia-400/10 px-5 py-5 sm:px-7">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-300/25 bg-violet-400/15 text-violet-200">
                            <FolderOpen size={21} />
                        </div>

                        <div>
                            <h2 className="text-lg font-bold text-content">
                                {category ? 'Modifica categoria' : 'Nuova categoria'}
                            </h2>
                            <p className="mt-1 text-xs text-content-subtle">
                                Organizza i prodotti del magazzino.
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
                        <label className="block">
                            <span className="mb-2 block text-sm font-semibold text-content">
                                Nome categoria *
                            </span>
                            <input
                                value={name}
                                onChange={(event) => setName(event.target.value)}
                                maxLength={120}
                                required
                                autoFocus
                                placeholder="Es. Materiali odontoiatrici"
                                className={inputClass}
                            />
                        </label>

                        <label className="block">
                            <span className="mb-2 block text-sm font-semibold text-content">
                                Descrizione
                            </span>
                            <textarea
                                value={description}
                                onChange={(event) => setDescription(event.target.value)}
                                maxLength={255}
                                rows={3}
                                placeholder="Descrizione facoltativa..."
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
                            className="min-h-11 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-950/20 transition hover:brightness-110 disabled:opacity-50"
                        >
                            {submitting
                                ? 'Salvataggio...'
                                : category
                                    ? 'Salva modifiche'
                                    : 'Crea categoria'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}