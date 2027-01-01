import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import {
    Archive,
    ChevronLeft,
    ChevronRight,
    ClipboardList,
    Mail,
    Phone,
    Plus,
    RefreshCw,
    Search,
    UserRound,
} from 'lucide-react'

import { Button } from '../../../components/ui/button'

import { PatientFormModal } from '../components/PatientFormModal'
import { PatientDetailsModal } from '../components/PatientDetailsModal'

import {
    getPatients,
    getPatient,
    archivePatient,
    restorePatient,
} from '../services/patientService'

import type {
    PatientDirectoryResponse,
    PatientDirectoryStatus,
    PatientProfile,
} from '../types/patient'

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        const validationMessages = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()

        return (
            validationMessages[0]
            ?? error.response?.data?.message
            ?? 'Non è stato possibile completare l’operazione.'
        )
    }

    return error instanceof Error
        ? error.message
        : 'Si è verificato un errore imprevisto.'
}

function formatDate(value: string | null): string {
    if (!value) {
        return '—'
    }

    return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    }).format(new Date(`${value.slice(0, 10)}T12:00:00`))
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

export function PatientsPage() {
    const [directory, setDirectory] =
        useState<PatientDirectoryResponse | null>(null)

    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)

    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')

    const [status, setStatus] =
        useState<PatientDirectoryStatus>('active')

    const [dentistId, setDentistId] = useState('')
    const [sortBy, setSortBy] =
        useState<'last_name' | 'created_at' | 'patient_number'>('last_name')

    const [sortDirection, setSortDirection] =
        useState<'asc' | 'desc'>('asc')

    const [page, setPage] = useState(1)
    const [refreshKey, setRefreshKey] = useState(0)

    const [showForm, setShowForm] = useState(false)
    const [formPatient, setFormPatient] =
        useState<PatientProfile | null>(null)

    const [detailPatientId, setDetailPatientId] =
        useState<number | null>(null)

    /*
     * Debounce the search input.
     */
    useEffect(() => {
        const timeout = window.setTimeout(() => {
            setSearch(searchInput.trim())
            setPage(1)
        }, 350)

        return () => window.clearTimeout(timeout)
    }, [searchInput])

    /*
     * Load the patient directory.
     */
    useEffect(() => {
        let active = true

        async function loadPatients() {
            setLoading(true)
            setError(null)

            try {
                const response = await getPatients({
                    search: search || undefined,
                    status,
                    dentist_id: dentistId
                        ? Number(dentistId)
                        : undefined,
                    sort_by: sortBy,
                    sort_direction: sortDirection,
                    per_page: 15,
                    page,
                })

                if (active) {
                    setDirectory(response)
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

        void loadPatients()

        return () => {
            active = false
        }
    }, [
        search,
        status,
        dentistId,
        sortBy,
        sortDirection,
        page,
        refreshKey,
    ])

    function refreshDirectory() {
        setRefreshKey((current) => current + 1)
    }

    function openCreateForm() {
        setFormPatient(null)
        setShowForm(true)
    }

    async function openEditForm(patientId: number) {
        setError(null)
        setSuccess(null)

        try {
            const response = await getPatient(patientId)

            setDetailPatientId(null)
            setFormPatient(response.patient)
            setShowForm(true)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        }
    }

    async function handleArchive(patientId: number) {
        if (!window.confirm(
            'Vuoi archiviare questo paziente? Lo storico resterà conservato.',
        )) {
            return
        }

        setError(null)
        setSuccess(null)

        try {
            const response = await archivePatient(patientId)

            setSuccess(response.message)
            refreshDirectory()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        }
    }

    async function handleRestore(patientId: number) {
        if (!window.confirm(
            'Vuoi ripristinare questo paziente?',
        )) {
            return
        }

        setError(null)
        setSuccess(null)

        try {
            const response = await restorePatient(patientId)

            setSuccess(response.message)
            refreshDirectory()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        }
    }

    function handleFormSaved() {
        setShowForm(false)
        setFormPatient(null)
        setSuccess(
            formPatient
                ? 'Anagrafica aggiornata correttamente.'
                : 'Paziente registrato correttamente.',
        )
        refreshDirectory()
    }

    const capabilities = directory?.capabilities

    const pagination = directory?.patients

    const patients = pagination?.data ?? []

    return (
        <section className="space-y-6">

            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">
                        ClinicFlow / Gestione clinica
                    </p>

                    <h1 className="mt-2 text-2xl font-bold tracking-tight text-content sm:text-3xl">
                        Pazienti
                    </h1>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
                        Gestisci le anagrafiche, i contatti e le informazioni amministrative dei pazienti.
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={refreshDirectory}
                        disabled={loading}
                    >
                        <RefreshCw
                            size={15}
                            className={loading ? 'animate-spin' : ''}
                        />
                        Aggiorna
                    </Button>

                    {capabilities?.create && (
                        <Button
                            size="sm"
                            onClick={openCreateForm}
                        >
                            <Plus size={16} />
                            Nuovo paziente
                        </Button>
                    )}
                </div>
            </div>

            {/* Summary cards */}
            {directory && (
                <div className="grid gap-4 sm:grid-cols-3">
                    <article className="glass-panel-violet rounded-2xl p-4">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-content-muted">
                                Pazienti attivi
                            </p>
                            <UserRound size={19} className="text-fuchsia-200" />
                        </div>

                        <p className="mt-3 text-2xl font-bold text-fuchsia-100">
                            {directory.summary.active}
                        </p>

                        <p className="mt-1 text-[11px] text-content-subtle">
                            Anagrafiche attualmente attive
                        </p>
                    </article>

                    <article className="glass-panel-pink rounded-2xl p-4">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-content-muted">
                                Nuovi questo mese
                            </p>
                            <Plus size={19} className="text-pink-200" />
                        </div>

                        <p className="mt-3 text-2xl font-bold text-pink-100">
                            {directory.summary.new_this_month}
                        </p>

                        <p className="mt-1 text-[11px] text-content-subtle">
                            Nuove registrazioni del mese
                        </p>
                    </article>

                    <article className="glass-panel-cyan rounded-2xl p-4">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-content-muted">
                                Pazienti archiviati
                            </p>
                            <Archive size={19} className="text-cyan-200" />
                        </div>

                        <p className="mt-3 text-2xl font-bold text-cyan-100">
                            {directory.summary.archived}
                        </p>

                        <p className="mt-1 text-[11px] text-content-subtle">
                            Profili conservati nello storico
                        </p>
                    </article>
                </div>
            )}

            {/* Feedback */}
            {error && (
                <div className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-4">
                    <p className="text-sm leading-6 text-rose-200">
                        {error}
                    </p>
                </div>
            )}

            {success && (
                <div className="rounded-xl border border-emerald-300/20 bg-emerald-400/10 p-3">
                    <p className="text-sm text-emerald-200">
                        {success}
                    </p>
                </div>
            )}

            {/* Search and filters */}
            <div className="glass-panel rounded-2xl p-4">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <label className="min-w-0 xl:col-span-2">
                        <span className="mb-1.5 block text-xs font-medium text-content-muted">
                            Cerca paziente
                        </span>

                        <div className="relative">
                            <Search
                                size={17}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle"
                            />

                            <input
                                type="search"
                                value={searchInput}
                                onChange={(event) => setSearchInput(event.target.value)}
                                placeholder="Nome, cognome, codice, email o telefono..."
                                className={`${inputClass} pl-10`}
                            />
                        </div>
                    </label>

                    <label>
                        <span className="mb-1.5 block text-xs font-medium text-content-muted">
                            Stato
                        </span>

                        <select
                            className={inputClass}
                            value={status}
                            onChange={(event) => {
                                setStatus(event.target.value as PatientDirectoryStatus)
                                setPage(1)
                            }}
                        >
                            <option value="active">Attivi</option>
                            <option value="archived">Archiviati</option>
                            <option value="all">Tutti</option>
                        </select>
                    </label>

                    <label>
                        <span className="mb-1.5 block text-xs font-medium text-content-muted">
                            Dentista di riferimento
                        </span>

                        <select
                            className={inputClass}
                            value={dentistId}
                            onChange={(event) => {
                                setDentistId(event.target.value)
                                setPage(1)
                            }}
                        >
                            <option value="">Tutti</option>

                            {directory?.dentists.map((dentist) => (
                                <option
                                    key={dentist.id}
                                    value={dentist.id}
                                >
                                    {dentist.name}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-content-subtle">
                            Ordina per
                        </span>

                        <select
                            className="glass-control min-h-9 rounded-lg px-2 text-xs text-content"
                            value={sortBy}
                            onChange={(event) => {
                                setSortBy(
                                    event.target.value as typeof sortBy,
                                )
                                setPage(1)
                            }}
                        >
                            <option value="last_name">Cognome</option>
                            <option value="created_at">Data registrazione</option>
                            <option value="patient_number">Codice paziente</option>
                        </select>

                        <select
                            className="glass-control min-h-9 rounded-lg px-2 text-xs text-content"
                            value={sortDirection}
                            onChange={(event) => {
                                setSortDirection(
                                    event.target.value as typeof sortDirection,
                                )
                                setPage(1)
                            }}
                        >
                            <option value="asc">Crescente</option>
                            <option value="desc">Decrescente</option>
                        </select>
                    </div>

                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearchInput('')
                            setSearch('')
                            setStatus('active')
                            setDentistId('')
                            setSortBy('last_name')
                            setSortDirection('asc')
                            setPage(1)
                        }}
                    >
                        Azzera filtri
                    </Button>
                </div>
            </div>

            {/* Patient directory */}
            <div className="glass-panel overflow-hidden rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-4 sm:px-5">
                    <div>
                        <h2 className="text-sm font-bold text-content">
                            Elenco pazienti
                        </h2>

                        <p className="mt-1 text-xs text-content-subtle">
                            {pagination
                                ? `${pagination.total} pazienti trovati`
                                : 'Caricamento elenco...'
                            }
                        </p>
                    </div>

                    {loading && (
                        <span className="flex items-center gap-2 text-[11px] text-cyan-200">
                            <RefreshCw size={13} className="animate-spin" />
                            Aggiornamento
                        </span>
                    )}
                </div>

                {loading && !directory ? (
                    <div className="flex min-h-64 flex-col items-center justify-center">
                        <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />
                        <p className="mt-4 text-sm text-content-muted">
                            Caricamento pazienti...
                        </p>
                    </div>
                ) : patients.length === 0 ? (
                    <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-300/20 bg-violet-400/10 text-violet-200">
                            <ClipboardList size={25} />
                        </div>

                        <h3 className="mt-4 text-sm font-bold text-content">
                            Nessun paziente trovato
                        </h3>

                        <p className="mt-2 max-w-md text-xs leading-5 text-content-subtle">
                            {status === 'active'
                                ? 'Non sono presenti pazienti attivi con i filtri selezionati.'
                                : 'Non risultano pazienti in questa sezione.'
                            }
                        </p>

                        {capabilities?.create && status === 'active' && (
                            <Button
                                size="sm"
                                className="mt-4"
                                onClick={openCreateForm}
                            >
                                <Plus size={15} />
                                Registra il primo paziente
                            </Button>
                        )}
                    </div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[760px] text-left">
                                <thead>
                                    <tr className="border-b border-white/10 bg-white/[0.025]">
                                        <th className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Paziente
                                        </th>

                                        <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Contatti
                                        </th>

                                        <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Data di nascita
                                        </th>

                                        <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Professionista
                                        </th>

                                        <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Stato
                                        </th>

                                        <th className="px-5 py-3 text-right text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Azioni
                                        </th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {patients.map((patient) => (
                                        <tr
                                            key={patient.id}
                                            className="border-b border-white/[0.06] transition hover:bg-white/[0.035]"
                                        >
                                            <td className="px-5 py-4">
                                                <button
                                                    type="button"
                                                    onClick={() => setDetailPatientId(patient.id)}
                                                    className="flex min-w-0 items-center gap-3 text-left"
                                                >
                                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-300/20 bg-gradient-to-br from-violet-400/20 to-cyan-400/15 text-xs font-bold text-violet-100">
                                                        {patient.first_name.charAt(0)}
                                                        {patient.last_name.charAt(0)}
                                                    </span>

                                                    <span className="min-w-0">
                                                        <span className="block truncate text-sm font-semibold text-content hover:text-cyan-200">
                                                            {patient.first_name} {patient.last_name}
                                                        </span>

                                                        <span className="mt-1 block text-[10px] text-content-subtle">
                                                            {patient.patient_number}
                                                        </span>
                                                    </span>
                                                </button>
                                            </td>

                                            <td className="px-4 py-4">
                                                <div className="space-y-1">
                                                    {patient.email && (
                                                        <p className="flex items-center gap-1.5 text-xs text-content-muted">
                                                            <Mail size={12} />
                                                            {patient.email}
                                                        </p>
                                                    )}

                                                    {patient.phone && (
                                                        <p className="flex items-center gap-1.5 text-xs text-content-muted">
                                                            <Phone size={12} />
                                                            {patient.phone}
                                                        </p>
                                                    )}

                                                    {!patient.email && !patient.phone && (
                                                        <span className="text-xs text-content-subtle">
                                                            Non specificati
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-4 py-4 text-xs text-content-muted">
                                                {formatDate(patient.date_of_birth)}
                                            </td>

                                            <td className="px-4 py-4 text-xs text-content-muted">
                                                {patient.reference_dentist?.name || 'Non assegnato'}
                                            </td>

                                            <td className="px-4 py-4">
                                                <span className={`
                                                    rounded-full px-2.5 py-1 text-[10px] font-semibold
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
                                            </td>

                                            <td className="px-5 py-4">
                                                <div className="flex justify-end gap-1">
                                                    {patient.status !== 'archived' && capabilities?.update && (
                                                        <Button
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() => void openEditForm(patient.id)}
                                                        >
                                                            Modifica
                                                        </Button>
                                                    )}

                                                    {patient.status === 'archived' && capabilities?.restore && (
                                                        <Button
                                                            size="sm"
                                                            variant="secondary"
                                                            onClick={() => void handleRestore(patient.id)}
                                                        >
                                                            Ripristina
                                                        </Button>
                                                    )}

                                                    {patient.status === 'active' && capabilities?.archive && (
                                                        <Button
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() => void handleArchive(patient.id)}
                                                            aria-label={`Archivia ${patient.first_name} ${patient.last_name}`}
                                                        >
                                                            <Archive size={14} />
                                                        </Button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        <div className="flex flex-col gap-3 border-t border-white/10 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                            <p className="text-xs text-content-subtle">
                                {pagination?.from ?? 0}
                                {' – '}
                                {pagination?.to ?? 0}
                                {' di '}
                                {pagination?.total ?? 0}
                                {' pazienti'}
                            </p>

                            <div className="flex items-center gap-2">
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={!pagination || pagination.current_page <= 1 || loading}
                                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                                >
                                    <ChevronLeft size={15} />
                                    Precedente
                                </Button>

                                <span className="min-w-20 text-center text-xs text-content-muted">
                                    Pagina {pagination?.current_page ?? 1}
                                    {' / '}
                                    {pagination?.last_page ?? 1}
                                </span>

                                <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={
                                        !pagination
                                        || pagination.current_page >= pagination.last_page
                                        || loading
                                    }
                                    onClick={() => setPage((current) => current + 1)}
                                >
                                    Successiva
                                    <ChevronRight size={15} />
                                </Button>
                            </div>
                        </div>
                    </>
                )}
            </div>

            {/* Create / edit modal */}
            {showForm && (
                <PatientFormModal
                    patient={formPatient}
                    dentists={directory?.dentists ?? []}
                    onClose={() => {
                        setShowForm(false)
                        setFormPatient(null)
                    }}
                    onSaved={handleFormSaved}
                />
            )}

            {/* Patient profile modal */}
            {detailPatientId !== null && (
                <PatientDetailsModal
                    patientId={detailPatientId}
                    onClose={() => setDetailPatientId(null)}
                    onEdit={(patient) => {
                        setDetailPatientId(null)
                        setFormPatient(patient)
                        setShowForm(true)
                    }}
                />
            )}
        </section>
    )
}