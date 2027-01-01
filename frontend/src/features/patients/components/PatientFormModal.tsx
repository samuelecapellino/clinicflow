import {
    useEffect,
    useState,
    type FormEvent,
    type ReactNode,
} from 'react'

import { isAxiosError } from 'axios'
import { UserRound, X } from 'lucide-react'

import { Button } from '../../../components/ui/button'

import {
    createPatient,
    updatePatient,
} from '../services/patientService'

import type {
    PatientDentist,
    PatientPayload,
    PatientProfile,
} from '../types/patient'

interface PatientFormModalProps {
    patient: PatientProfile | null
    dentists: PatientDentist[]
    onClose: () => void
    onSaved: () => void
}

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

interface PatientDraft {
    first_name: string
    last_name: string
    email: string
    phone: string
    date_of_birth: string
    gender: string
    address: string
    city: string
    postal_code: string
    emergency_contact_name: string
    emergency_contact_phone: string
    administrative_notes: string
    reference_dentist_id: string
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

function createDraft(patient: PatientProfile | null): PatientDraft {
    return {
        first_name: patient?.first_name ?? '',
        last_name: patient?.last_name ?? '',
        email: patient?.email ?? '',
        phone: patient?.phone ?? '',
        date_of_birth: patient?.date_of_birth ?? '',
        gender: patient?.gender ?? '',
        address: patient?.address ?? '',
        city: patient?.city ?? '',
        postal_code: patient?.postal_code ?? '',
        emergency_contact_name: patient?.emergency_contact_name ?? '',
        emergency_contact_phone: patient?.emergency_contact_phone ?? '',
        administrative_notes: patient?.administrative_notes ?? '',
        reference_dentist_id: patient?.reference_dentist?.id
            ? String(patient.reference_dentist.id)
            : '',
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
            ?? 'Non è stato possibile salvare il paziente.'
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

export function PatientFormModal({
    patient,
    dentists,
    onClose,
    onSaved,
}: PatientFormModalProps) {
    const [draft, setDraft] = useState<PatientDraft>(
        () => createDraft(patient),
    )

    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        setDraft(createDraft(patient))
        setError(null)
    }, [patient])

    function updateField<K extends keyof PatientDraft>(
        field: K,
        value: PatientDraft[K],
    ) {
        setDraft((current) => ({
            ...current,
            [field]: value,
        }))
    }

    function nullable(value: string): string | null {
        return value.trim() || null
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError(null)

        const payload: PatientPayload = {
            first_name: draft.first_name.trim(),
            last_name: draft.last_name.trim(),
            email: nullable(draft.email),
            phone: nullable(draft.phone),
            date_of_birth: nullable(draft.date_of_birth),
            gender: nullable(draft.gender),
            address: nullable(draft.address),
            city: nullable(draft.city),
            postal_code: nullable(draft.postal_code),
            emergency_contact_name: nullable(
                draft.emergency_contact_name,
            ),
            emergency_contact_phone: nullable(
                draft.emergency_contact_phone,
            ),
            administrative_notes: nullable(
                draft.administrative_notes,
            ),
            reference_dentist_id: draft.reference_dentist_id
                ? Number(draft.reference_dentist_id)
                : null,
        }

        setSubmitting(true)

        try {
            if (patient) {
                await updatePatient(patient.id, payload)
            } else {
                await createPatient(payload)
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
            <div className="glass-panel my-auto w-full max-w-4xl overflow-hidden rounded-3xl shadow-2xl shadow-black/40">
                <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-violet-400/15 via-transparent to-cyan-400/10 px-5 py-5 sm:px-7">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-300/25 bg-violet-400/15 text-violet-200">
                            <UserRound size={21} />
                        </div>

                        <div>
                            <h2 className="text-lg font-bold text-content">
                                {patient ? 'Modifica paziente' : 'Nuovo paziente'}
                            </h2>

                            <p className="mt-1 text-xs text-content-subtle">
                                {patient
                                    ? `Anagrafica ${patient.patient_number}`
                                    : 'Inserisci i dati amministrativi del nuovo paziente.'
                                }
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

                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                <FormField label="Nome *">
                                    <input
                                        required
                                        maxLength={100}
                                        className={inputClass}
                                        value={draft.first_name}
                                        onChange={(event) => updateField(
                                            'first_name',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    />
                                </FormField>

                                <FormField label="Cognome *">
                                    <input
                                        required
                                        maxLength={100}
                                        className={inputClass}
                                        value={draft.last_name}
                                        onChange={(event) => updateField(
                                            'last_name',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    />
                                </FormField>

                                <FormField label="Data di nascita">
                                    <input
                                        type="date"
                                        max={new Date().toISOString().slice(0, 10)}
                                        className={inputClass}
                                        value={draft.date_of_birth}
                                        onChange={(event) => updateField(
                                            'date_of_birth',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    />
                                </FormField>

                                <FormField label="Genere">
                                    <select
                                        className={inputClass}
                                        value={draft.gender}
                                        onChange={(event) => updateField(
                                            'gender',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    >
                                        <option value="">Non specificato</option>
                                        <option value="male">Maschio</option>
                                        <option value="female">Femmina</option>
                                        <option value="other">Altro</option>
                                        <option value="not_specified">Preferisco non indicarlo</option>
                                    </select>
                                </FormField>

                                <FormField label="Dentista di riferimento">
                                    <select
                                        className={inputClass}
                                        value={draft.reference_dentist_id}
                                        onChange={(event) => updateField(
                                            'reference_dentist_id',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    >
                                        <option value="">Non assegnato</option>

                                        {dentists.map((dentist) => (
                                            <option
                                                key={dentist.id}
                                                value={dentist.id}
                                            >
                                                {dentist.name}
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            </div>
                        </section>

                        <section className="border-t border-white/10 pt-5">
                            <h3 className="mb-4 text-sm font-bold text-cyan-200">
                                Contatti
                            </h3>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField label="Email">
                                    <input
                                        type="email"
                                        maxLength={255}
                                        className={inputClass}
                                        value={draft.email}
                                        onChange={(event) => updateField(
                                            'email',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    />
                                </FormField>

                                <FormField label="Telefono">
                                    <input
                                        type="tel"
                                        maxLength={30}
                                        className={inputClass}
                                        value={draft.phone}
                                        onChange={(event) => updateField(
                                            'phone',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    />
                                </FormField>

                                <FormField label="Indirizzo">
                                    <input
                                        maxLength={255}
                                        className={inputClass}
                                        value={draft.address}
                                        onChange={(event) => updateField(
                                            'address',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    />
                                </FormField>

                                <FormField label="Città">
                                    <input
                                        maxLength={100}
                                        className={inputClass}
                                        value={draft.city}
                                        onChange={(event) => updateField(
                                            'city',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    />
                                </FormField>

                                <FormField label="CAP">
                                    <input
                                        maxLength={20}
                                        className={inputClass}
                                        value={draft.postal_code}
                                        onChange={(event) => updateField(
                                            'postal_code',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    />
                                </FormField>
                            </div>
                        </section>

                        <section className="border-t border-white/10 pt-5">
                            <h3 className="mb-4 text-sm font-bold text-pink-200">
                                Contatto di emergenza
                            </h3>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField label="Nome contatto">
                                    <input
                                        maxLength={200}
                                        className={inputClass}
                                        value={draft.emergency_contact_name}
                                        onChange={(event) => updateField(
                                            'emergency_contact_name',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    />
                                </FormField>

                                <FormField label="Telefono contatto">
                                    <input
                                        type="tel"
                                        maxLength={30}
                                        className={inputClass}
                                        value={draft.emergency_contact_phone}
                                        onChange={(event) => updateField(
                                            'emergency_contact_phone',
                                            event.target.value,
                                        )}
                                        disabled={submitting}
                                    />
                                </FormField>
                            </div>
                        </section>

                        <section className="border-t border-white/10 pt-5">
                            <h3 className="mb-4 text-sm font-bold text-violet-200">
                                Note amministrative
                            </h3>

                            <FormField label="Note (non cliniche)">
                                <textarea
                                    rows={4}
                                    maxLength={10000}
                                    className={`${inputClass} resize-y`}
                                    placeholder="Informazioni amministrative e organizzative..."
                                    value={draft.administrative_notes}
                                    onChange={(event) => updateField(
                                        'administrative_notes',
                                        event.target.value,
                                    )}
                                    disabled={submitting}
                                />
                            </FormField>
                        </section>

                        {error && (
                            <div className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-3">
                                <p className="text-sm leading-6 text-rose-200">
                                    {error}
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col-reverse gap-3 border-t border-white/10 bg-white/[0.025] p-5 sm:flex-row sm:justify-end sm:px-7">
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
                                : patient
                                    ? 'Salva modifiche'
                                    : 'Registra paziente'
                            }
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    )
}