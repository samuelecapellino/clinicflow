import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import {
    CalendarDays,
    Mail,
    MapPin,
    Phone,
    Pencil,
    UserRound,
    X,
} from 'lucide-react'

import { Button } from '../../../components/ui/button'

import { getPatient } from '../services/patientService'

import type {
    PatientDetailsResponse,
    PatientProfile,
} from '../types/patient'

import { ClinicalWorkspace } from '../../clinical-records/components/ClinicalWorkspace'

interface PatientDetailsModalProps {
    patientId: number
    onClose: () => void
    onEdit: (patient: PatientProfile) => void
}

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

const appointmentStatusLabels: Record<string, string> = {
    scheduled: 'Programmato',
    confirmed: 'Confermato',
    checked_in: 'In attesa',
    in_progress: 'In corso',
    completed: 'Completato',
    cancelled: 'Cancellato',
    no_show: 'Non presentato',
}

const appointmentStatusStyles: Record<string, string> = {
    scheduled: 'bg-blue-400/15 text-blue-200',
    confirmed: 'bg-cyan-400/15 text-cyan-200',
    checked_in: 'bg-amber-400/15 text-amber-200',
    in_progress: 'bg-violet-400/15 text-violet-200',
    completed: 'bg-emerald-400/15 text-emerald-200',
    cancelled: 'bg-rose-400/15 text-rose-200',
    no_show: 'bg-orange-400/15 text-orange-200',
}

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        return (
            error.response?.data?.message
            ?? 'Non è stato possibile caricare la scheda paziente.'
        )
    }

    return 'Si è verificato un errore imprevisto.'
}

function formatDate(value: string | null): string {
    if (!value) {
        return 'Non specificata'
    }

    return new Intl.DateTimeFormat('it-IT', {
        dateStyle: 'long',
    }).format(new Date(`${value.slice(0, 10)}T12:00:00`))
}

function formatDateTime(value: string | null): string {
    if (!value) {
        return 'Data non disponibile'
    }

    return new Intl.DateTimeFormat('it-IT', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value))
}

function InfoItem({
    label,
    value,
    icon: Icon,
}: {
    label: string
    value: string
    icon?: typeof UserRound
}) {
    return (
        <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                {label}
            </p>

            <div className="mt-1.5 flex min-w-0 items-center gap-2">
                {Icon && (
                    <Icon
                        size={14}
                        className="shrink-0 text-violet-300"
                    />
                )}

                <p className="truncate text-sm font-medium text-content">
                    {value}
                </p>
            </div>
        </div>
    )
}

export function PatientDetailsModal({
    patientId,
    onClose,
    onEdit,
}: PatientDetailsModalProps) {
    const [data, setData] =
        useState<PatientDetailsResponse | null>(null)

    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        let active = true

        async function loadPatient() {
            setLoading(true)
            setError(null)

            try {
                const response = await getPatient(patientId)

                if (active) {
                    setData(response)
                }
            } catch (requestError: unknown) {
                if (active) {
                    setError(getErrorMessage(requestError))
                }
            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        void loadPatient()

        return () => {
            active = false
        }
    }, [patientId])

    const patient = data?.patient

    return (
        <div
            className="fixed inset-0 z-[130] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-3 backdrop-blur-md sm:p-6"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                    onClose()
                }
            }}
        >
            <div className="glass-panel my-auto w-full max-w-4xl overflow-hidden rounded-3xl shadow-2xl shadow-black/40">
                <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-violet-400/15 via-transparent to-cyan-400/10 px-5 py-5 sm:px-7">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-300/25 bg-violet-400/15 text-violet-200">
                            <UserRound size={21} />
                        </div>

                        <div className="min-w-0">
                            <h2 className="truncate text-lg font-bold text-content">
                                Scheda paziente
                            </h2>

                            <p className="mt-1 text-xs text-content-subtle">
                                Profilo amministrativo e storico appuntamenti
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Chiudi scheda"
                        className="rounded-xl border border-white/10 p-2 text-content-muted transition hover:bg-white/10 hover:text-white"
                    >
                        <X size={19} />
                    </button>
                </div>

                <div className="max-h-[75vh] space-y-6 overflow-y-auto p-5 sm:p-7">
                    {loading && (
                        <div className="flex min-h-52 flex-col items-center justify-center">
                            <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />
                            <p className="mt-4 text-sm text-content-muted">
                                Caricamento scheda paziente...
                            </p>
                        </div>
                    )}

                    {error && (
                        <div className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-4">
                            <p className="text-sm text-rose-200">{error}</p>
                        </div>
                    )}

                    {patient && data && (
                        <>
                            <section className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.035] p-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex min-w-0 items-center gap-3">
                                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-300/25 to-violet-300/20 text-xl font-bold text-fuchsia-100">
                                        {patient.first_name.charAt(0).toUpperCase()}
                                        {patient.last_name.charAt(0).toUpperCase()}
                                    </div>

                                    <div className="min-w-0">
                                        <h3 className="truncate text-lg font-bold text-content">
                                            {patient.first_name} {patient.last_name}
                                        </h3>

                                        <p className="mt-1 text-xs text-content-subtle">
                                            {patient.patient_number}
                                        </p>

                                        <span className={`
                                            mt-2 inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold
                                            ${patient.status === 'active'
                                                ? 'bg-emerald-400/10 text-emerald-200'
                                                : 'bg-amber-400/10 text-amber-200'
                                            }
                                        `}>
                                            {patient.status === 'active'
                                                ? 'Attivo'
                                                : patient.status === 'archived'
                                                    ? 'Archiviato'
                                                    : 'Inattivo'
                                            }
                                        </span>
                                    </div>
                                </div>

                                {patient.status === 'active' && (
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => onEdit(patient)}
                                    >
                                        <Pencil size={14} />
                                        Modifica anagrafica
                                    </Button>
                                )}
                            </section>

                            <section>
                                <h3 className="mb-4 text-sm font-bold text-violet-200">
                                    Informazioni personali
                                </h3>

                                <div className="grid gap-5 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:grid-cols-2 lg:grid-cols-3">
                                    <InfoItem
                                        label="Data di nascita"
                                        value={formatDate(patient.date_of_birth)}
                                        icon={CalendarDays}
                                    />

                                    <InfoItem
                                        label="Genere"
                                        value={patient.gender || 'Non specificato'}
                                        icon={UserRound}
                                    />

                                    <InfoItem
                                        label="Dentista di riferimento"
                                        value={patient.reference_dentist?.name || 'Non assegnato'}
                                        icon={UserRound}
                                    />
                                </div>
                            </section>

                            <section>
                                <h3 className="mb-4 text-sm font-bold text-cyan-200">
                                    Contatti e indirizzo
                                </h3>

                                <div className="grid gap-5 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:grid-cols-2 lg:grid-cols-3">
                                    <InfoItem
                                        label="Email"
                                        value={patient.email || 'Non specificata'}
                                        icon={Mail}
                                    />

                                    <InfoItem
                                        label="Telefono"
                                        value={patient.phone || 'Non specificato'}
                                        icon={Phone}
                                    />

                                    <InfoItem
                                        label="Indirizzo"
                                        value={patient.address || 'Non specificato'}
                                        icon={MapPin}
                                    />

                                    <InfoItem
                                        label="Città"
                                        value={patient.city || 'Non specificata'}
                                    />

                                    <InfoItem
                                        label="CAP"
                                        value={patient.postal_code || 'Non specificato'}
                                    />
                                </div>
                            </section>

                            <section>
                                <h3 className="mb-4 text-sm font-bold text-pink-200">
                                    Contatto di emergenza
                                </h3>

                                <div className="grid gap-5 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:grid-cols-2">
                                    <InfoItem
                                        label="Nome"
                                        value={patient.emergency_contact_name || 'Non specificato'}
                                    />

                                    <InfoItem
                                        label="Telefono"
                                        value={patient.emergency_contact_phone || 'Non specificato'}
                                        icon={Phone}
                                    />
                                </div>
                            </section>

                            {patient.administrative_notes && (
                                <section>
                                    <h3 className="mb-3 text-sm font-bold text-violet-200">
                                        Note amministrative
                                    </h3>

                                    <p className="whitespace-pre-wrap rounded-xl border border-white/10 bg-white/[0.025] p-4 text-sm leading-6 text-content-muted">
                                        {patient.administrative_notes}
                                    </p>
                                </section>
                            )}

                            <section className="border-t border-white/10 pt-5">
                                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                                    <div>
                                        <h3 className="text-sm font-bold text-cyan-200">
                                            Storico appuntamenti
                                        </h3>

                                        <p className="mt-1 text-xs text-content-subtle">
                                            Ultimi 15 appuntamenti registrati.
                                        </p>
                                    </div>

                                    <div className="flex gap-4">
                                        <div>
                                            <p className="text-[10px] text-content-subtle">
                                                Totali
                                            </p>
                                            <p className="text-lg font-bold text-content">
                                                {data.summary.appointments_total}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-[10px] text-content-subtle">
                                                Futuri
                                            </p>
                                            <p className="text-lg font-bold text-cyan-200">
                                                {data.summary.upcoming_appointments}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {data.appointments.length === 0 ? (
                                    <div className="rounded-xl border border-dashed border-outline p-6 text-center">
                                        <CalendarDays
                                            size={22}
                                            className="mx-auto text-content-subtle"
                                        />

                                        <p className="mt-2 text-sm text-content-muted">
                                            Nessun appuntamento registrato.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {data.appointments.map((appointment) => (
                                            <div
                                                key={appointment.id}
                                                className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3 sm:flex-row sm:items-center sm:justify-between"
                                            >
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-content">
                                                        {appointment.title || 'Appuntamento'}
                                                    </p>

                                                    <p className="mt-1 text-xs text-content-muted">
                                                        {formatDateTime(appointment.start_at)}
                                                    </p>

                                                    <p className="mt-1 text-[11px] text-content-subtle">
                                                        {appointment.dentist_name || 'Professionista non assegnato'}
                                                        {' · '}
                                                        {appointment.room_name || 'Sala non assegnata'}
                                                    </p>
                                                </div>

                                                <span className={`
                                                    w-fit shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold
                                                    ${appointmentStatusStyles[appointment.status] ?? 'bg-white/10 text-content-muted'}
                                                `}>
                                                    {appointmentStatusLabels[appointment.status] ?? appointment.status}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </section>
                            {patient.status === 'active' && (
                                <ClinicalWorkspace patientId={patient.id} />
                            )}
                        </>
                    )}
                </div>

                <div className="flex justify-end border-t border-white/10 bg-white/[0.025] p-5 sm:px-7">
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={onClose}
                    >
                        Chiudi
                    </Button>
                </div>
            </div>
        </div>
    )
}