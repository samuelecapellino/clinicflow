import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { isAxiosError } from 'axios'
import { UserRound, X } from 'lucide-react'

import { Button } from '../../../components/ui/button'

import { updateStaff } from '../services/staffService'

import type {
    StaffMember,
    StaffPayload,
    StaffRole,
} from '../types/staff'

interface StaffFormModalProps {
    staff: StaffMember
    roles: StaffRole[]
    onClose: () => void
    onSaved: () => void
}

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

interface StaffDraft {
    first_name: string
    last_name: string
    phone: string
    role_id: string
    professional_license_number: string
    specialization: string
    biography: string
    calendar_color: string
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

function createDraft(staff: StaffMember): StaffDraft {
    return {
        first_name: staff.first_name ?? '',
        last_name: staff.last_name ?? '',
        phone: staff.phone ?? '',
        role_id: staff.role ? String(staff.role.id) : '',
        professional_license_number:
            staff.professional_profile?.professional_license_number ?? '',
        specialization:
            staff.professional_profile?.specialization ?? '',
        biography:
            staff.professional_profile?.biography ?? '',
        calendar_color:
            staff.professional_profile?.calendar_color ?? '#6366F1',
    }
}

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        const validationMessages = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()

        return (
            validationMessages[0]
            ?? error.response?.data?.message
            ?? 'Non è stato possibile aggiornare il collaboratore.'
        )
    }

    return error instanceof Error
        ? error.message
        : 'Si è verificato un errore imprevisto.'
}

function FormField({
    label,
    children,
}: {
    label: string
    children: ReactNode
}) {
    return (
        <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-medium text-content-muted">
                {label}
            </span>
            {children}
        </label>
    )
}

export function StaffFormModal({
    staff,
    roles,
    onClose,
    onSaved,
}: StaffFormModalProps) {
    const [draft, setDraft] = useState<StaffDraft>(
        () => createDraft(staff),
    )

    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        setDraft(createDraft(staff))
        setError(null)
    }, [staff])

    function updateField<K extends keyof StaffDraft>(
        field: K,
        value: StaffDraft[K],
    ) {
        setDraft((current) => ({
            ...current,
            [field]: value,
        }))
    }

    function nullable(value: string): string | null {
        return value.trim() || null
    }

    const selectedRole = roles.find(
        (role) => role.id === Number(draft.role_id),
    )

    const isProfessional = [
        'dentist',
        'hygienist',
    ].includes(selectedRole?.slug ?? '')

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError(null)

        if (!draft.role_id) {
            setError('Seleziona un ruolo per il collaboratore.')
            return
        }

        const payload: StaffPayload = {
            first_name: draft.first_name.trim(),
            last_name: draft.last_name.trim(),
            phone: nullable(draft.phone),
            role_id: Number(draft.role_id),
        }

        if (isProfessional) {
            payload.professional_license_number = nullable(
                draft.professional_license_number,
            )

            payload.specialization = nullable(
                draft.specialization,
            )

            payload.biography = nullable(draft.biography)
            payload.calendar_color = draft.calendar_color
        }

        setSubmitting(true)

        try {
            await updateStaff(staff.id, payload)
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
            <div className="glass-panel my-auto w-full max-w-3xl overflow-hidden rounded-3xl shadow-2xl shadow-black/40">
                <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-violet-400/15 via-transparent to-cyan-400/10 px-5 py-5 sm:px-7">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-300/25 bg-violet-400/15 text-violet-200">
                            <UserRound size={21} />
                        </div>

                        <div>
                            <h2 className="text-lg font-bold text-content">
                                Modifica collaboratore
                            </h2>

                            <p className="mt-1 text-xs text-content-subtle">
                                {staff.email ?? 'Profilo del personale'}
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
                    <div className="max-h-[70vh] space-y-6 overflow-y-auto p-5 sm:p-7">
                        <section>
                            <h3 className="mb-4 text-sm font-bold text-violet-200">
                                Informazioni personali
                            </h3>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField label="Nome *">
                                    <input
                                        required
                                        maxLength={100}
                                        className={inputClass}
                                        value={draft.first_name}
                                        onChange={(event) =>
                                            updateField(
                                                'first_name',
                                                event.target.value,
                                            )
                                        }
                                        disabled={submitting}
                                    />
                                </FormField>

                                <FormField label="Cognome *">
                                    <input
                                        required
                                        maxLength={100}
                                        className={inputClass}
                                        value={draft.last_name}
                                        onChange={(event) =>
                                            updateField(
                                                'last_name',
                                                event.target.value,
                                            )
                                        }
                                        disabled={submitting}
                                    />
                                </FormField>

                                <FormField label="Email aziendale">
                                    <input
                                        type="email"
                                        className={`${inputClass} opacity-60`}
                                        value={staff.email ?? ''}
                                        disabled
                                    />
                                </FormField>

                                <FormField label="Telefono">
                                    <input
                                        type="tel"
                                        maxLength={40}
                                        className={inputClass}
                                        value={draft.phone}
                                        onChange={(event) =>
                                            updateField(
                                                'phone',
                                                event.target.value,
                                            )
                                        }
                                        disabled={submitting}
                                    />
                                </FormField>
                            </div>
                        </section>

                        <section className="border-t border-white/10 pt-5">
                            <h3 className="mb-4 text-sm font-bold text-cyan-200">
                                Ruolo e autorizzazioni
                            </h3>

                            <FormField label="Ruolo *">
                                <select
                                    required
                                    className={inputClass}
                                    value={draft.role_id}
                                    onChange={(event) =>
                                        updateField(
                                            'role_id',
                                            event.target.value,
                                        )
                                    }
                                    disabled={submitting}
                                >
                                    <option value="">
                                        Seleziona un ruolo
                                    </option>

                                    {roles.map((role) => (
                                        <option
                                            key={role.id}
                                            value={role.id}
                                        >
                                            {role.name}
                                        </option>
                                    ))}
                                </select>
                            </FormField>

                            <p className="mt-2 text-xs leading-5 text-content-subtle">
                                Il cambio di ruolo aggiorna le autorizzazioni
                                del collaboratore secondo la configurazione
                                dei permessi dello studio.
                            </p>
                        </section>

                        {isProfessional && (
                            <section className="border-t border-white/10 pt-5">
                                <h3 className="mb-4 text-sm font-bold text-fuchsia-200">
                                    Profilo professionale
                                </h3>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <FormField label="Numero iscrizione / licenza">
                                        <input
                                            maxLength={100}
                                            className={inputClass}
                                            value={draft.professional_license_number}
                                            onChange={(event) =>
                                                updateField(
                                                    'professional_license_number',
                                                    event.target.value,
                                                )
                                            }
                                            disabled={submitting}
                                        />
                                    </FormField>

                                    <FormField label="Specializzazione">
                                        <input
                                            maxLength={150}
                                            className={inputClass}
                                            value={draft.specialization}
                                            onChange={(event) =>
                                                updateField(
                                                    'specialization',
                                                    event.target.value,
                                                )
                                            }
                                            disabled={submitting}
                                        />
                                    </FormField>

                                    <FormField label="Colore calendario">
                                        <div className="flex min-h-11 items-center gap-3 rounded-xl border border-outline bg-slate-950/30 px-3">
                                            <input
                                                type="color"
                                                value={draft.calendar_color}
                                                onChange={(event) =>
                                                    updateField(
                                                        'calendar_color',
                                                        event.target.value,
                                                    )
                                                }
                                                disabled={submitting}
                                                className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent"
                                            />

                                            <span className="text-xs text-content-muted">
                                                {draft.calendar_color}
                                            </span>
                                        </div>
                                    </FormField>

                                    <FormField label="Biografia professionale">
                                        <textarea
                                            rows={3}
                                            maxLength={5000}
                                            className={`${inputClass} resize-y`}
                                            value={draft.biography}
                                            onChange={(event) =>
                                                updateField(
                                                    'biography',
                                                    event.target.value,
                                                )
                                            }
                                            disabled={submitting}
                                        />
                                    </FormField>
                                </div>
                            </section>
                        )}

                        {error && (
                            <div className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-3">
                                <p className="text-xs leading-5 text-rose-200">
                                    {error}
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col-reverse gap-2 border-t border-white/10 px-5 py-4 sm:flex-row sm:justify-end sm:px-7">
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={onClose}
                            disabled={submitting}
                        >
                            Annulla
                        </Button>

                        <Button
                            type="submit"
                            disabled={submitting}
                        >
                            {submitting
                                ? 'Salvataggio...'
                                : 'Salva modifiche'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    )
}