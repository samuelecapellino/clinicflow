
import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import {
    Activity,
    ArrowLeft,
    ChevronLeft,
    ChevronRight,
    ClipboardList,
    FileText,
    FolderOpen,
    Search,
    ShieldCheck,
    Stethoscope,
} from 'lucide-react'

import { Button } from '../../../components/ui/button'
import { ClinicalWorkspace } from '../components/ClinicalWorkspace'

import { getClinicalDirectory } from '../services/clinicalDirectoryService'

import type {
    ClinicalDirectoryPagination,
    ClinicalDirectoryPatient,
} from '../types/clinicalDirectory'

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        const status = error.response?.status
        const validationMessage = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()[0]

        if (status === 403) {
            return 'Il tuo account non dispone del permesso necessario per consultare le cartelle cliniche.'
        }

        if (status === 404) {
            return 'La cartella richiesta non è disponibile o non è accessibile.'
        }

        return (
            validationMessage
            ?? error.response?.data?.message
            ?? 'Non è stato possibile caricare le cartelle cliniche.'
        )
    }

    return error instanceof Error
        ? error.message
        : 'Si è verificato un errore imprevisto.'
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

function CountItem({
    icon: Icon,
    label,
    count,
}: {
    icon: typeof FileText
    label: string
    count: number
}) {
    return (
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.025] px-2.5 py-1.5 text-[11px] text-content-muted">
            <Icon size={13} className="text-violet-300" />
            <span>{count}</span>
            <span>{label}</span>
        </span>
    )
}

export function ClinicalRecordsPage() {
    const [pagination, setPagination] =
        useState<ClinicalDirectoryPagination | null>(null)

    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')
    const [page, setPage] = useState(1)

    const [selectedPatient, setSelectedPatient] =
        useState<ClinicalDirectoryPatient | null>(null)

    /*
     * Debounce search to avoid a request for every keystroke.
     */
    useEffect(() => {
        const timeout = window.setTimeout(() => {
            setSearch(searchInput.trim())
            setPage(1)
        }, 350)

        return () => window.clearTimeout(timeout)
    }, [searchInput])

    /*
     * Load only patients visible in the clinical access scope.
     */
    useEffect(() => {
        let active = true

        async function loadDirectory() {
            setLoading(true)
            setError(null)

            try {
                const response = await getClinicalDirectory({
                    search: search || undefined,
                    per_page: 12,
                    page,
                })

                if (active) {
                    setPagination(response.patients)
                }
            } catch (requestError: unknown) {
                if (active) {
                    setError(getErrorMessage(requestError))
                    setPagination(null)
                }
            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        void loadDirectory()

        return () => {
            active = false
        }
    }, [search, page])

    /*
     * Open the clinical workspace without opening the administrative
     * patient profile modal.
     */
    function openClinicalFolder(patient: ClinicalDirectoryPatient) {
        setSelectedPatient(patient)
        setError(null)
    }

    if (selectedPatient) {
        return (
            <section className="space-y-5">
                <div className="flex flex-col gap-4">
                    <div>
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setSelectedPatient(null)}
                        >
                            <ArrowLeft size={15} />
                            Torna alle cartelle
                        </Button>
                    </div>

                    <div className="flex flex-col gap-3 rounded-2xl border border-violet-300/20 bg-violet-400/[0.045] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                        <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-violet-300/20 bg-violet-400/10 text-violet-200">
                                <FolderOpen size={22} />
                            </div>

                            <div className="min-w-0">
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                    Cartella clinica
                                </p>

                                <h1 className="mt-1 truncate text-lg font-bold text-content">
                                    {selectedPatient.first_name}{' '}
                                    {selectedPatient.last_name}
                                </h1>

                                <p className="mt-1 text-xs text-content-muted">
                                    Codice paziente: {selectedPatient.patient_number}
                                    {' · '}
                                    {selectedPatient.reference_dentist?.name
                                        ?? 'Professionista non assegnato'
                                    }
                                </p>
                            </div>
                        </div>

                        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-3 py-1.5 text-[10px] font-semibold text-emerald-200">
                            <ShieldCheck size={13} />
                            Accesso clinico
                        </span>
                    </div>
                </div>

                <ClinicalWorkspace patientId={selectedPatient.id} />
            </section>
        )
    }

    return (
        <section className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <div className="flex items-center gap-2">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-300/20 bg-violet-400/10 text-violet-200">
                            <ClipboardList size={20} />
                        </div>

                        <div>
                            <h1 className="text-xl font-bold text-content">
                                Cartelle cliniche
                            </h1>
                            <p className="mt-1 text-xs text-content-subtle">
                                Consultazione della documentazione clinica dei pazienti autorizzati.
                            </p>
                        </div>
                    </div>
                </div>

                <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1.5 text-[10px] font-semibold text-violet-200">
                    <ShieldCheck size={13} />
                    Dati clinici riservati
                </span>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-sm font-bold text-content">
                            Archivio cartelle
                        </h2>
                        <p className="mt-1 text-xs text-content-subtle">
                            Cerca per nome, cognome o codice identificativo del paziente.
                        </p>
                    </div>

                    <div className="text-xs text-content-muted">
                        {pagination
                            ? `${pagination.total} cartelle disponibili`
                            : 'Caricamento archivio...'
                        }
                    </div>
                </div>

                <div className="relative mt-4">
                    <Search
                        size={17}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle"
                    />

                    <input
                        type="search"
                        className={`${inputClass} pl-10`}
                        value={searchInput}
                        onChange={(event) => setSearchInput(event.target.value)}
                        placeholder="Cerca paziente o codice..."
                        aria-label="Cerca cartelle cliniche"
                    />
                </div>
            </div>

            {error && (
                <div
                    role="alert"
                    className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-3 text-sm text-rose-200"
                >
                    {error}
                </div>
            )}

            {loading ? (
                <div className="flex min-h-48 flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.025]">
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />
                    <p className="mt-3 text-xs text-content-muted">
                        Caricamento cartelle cliniche...
                    </p>
                </div>
            ) : pagination && pagination.data.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-outline p-9 text-center">
                    <FolderOpen
                        size={30}
                        className="mx-auto text-content-subtle"
                    />

                    <p className="mt-3 text-sm font-semibold text-content">
                        {search
                            ? 'Nessuna cartella trovata.'
                            : 'Nessuna cartella clinica disponibile.'
                        }
                    </p>

                    <p className="mt-1 text-xs text-content-subtle">
                        {search
                            ? 'Prova a modificare i termini della ricerca.'
                            : 'Le cartelle dei pazienti autorizzati appariranno qui.'
                        }
                    </p>
                </div>
            ) : pagination ? (
                <>
                    <div className="space-y-3">
                        {pagination.data.map((patient) => (
                            <article
                                key={patient.id}
                                className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 transition hover:border-violet-300/20 hover:bg-white/[0.045] sm:p-5"
                            >
                                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                                    <div className="flex min-w-0 items-start gap-3">
                                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-300/15 bg-violet-400/10 text-violet-200">
                                            <FolderOpen size={19} />
                                        </div>

                                        <div className="min-w-0">
                                            <h3 className="truncate text-sm font-bold text-content">
                                                {patient.first_name}{' '}
                                                {patient.last_name}
                                            </h3>

                                            <p className="mt-1 text-xs text-content-muted">
                                                Codice: {patient.patient_number}
                                            </p>

                                            <p className="mt-1 text-[11px] text-content-subtle">
                                                {patient.reference_dentist?.name
                                                    ? `Professionista: ${patient.reference_dentist.name}`
                                                    : 'Professionista non assegnato'
                                                }
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex flex-col gap-3 lg:items-end">
                                        <div className="flex flex-wrap gap-2">
                                            <CountItem
                                                icon={Activity}
                                                label="Registrazioni"
                                                count={patient.clinical_records_count}
                                            />

                                            <CountItem
                                                icon={ClipboardList}
                                                label="Odontogrammi"
                                                count={patient.odontograms_count}
                                            />

                                            <CountItem
                                                icon={FileText}
                                                label="Documenti"
                                                count={patient.clinical_documents_count}
                                            />

                                            <CountItem
                                                icon={Stethoscope}
                                                label="Trattamenti"
                                                count={patient.patient_treatments_count}
                                            />
                                        </div>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="secondary"
                                            onClick={() => openClinicalFolder(patient)}
                                        >
                                            <FolderOpen size={14} />
                                            Apri cartella
                                        </Button>
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                        <p className="text-xs text-content-muted">
                            Pagina {pagination.current_page} di {pagination.last_page}
                            {' · '}
                            {pagination.total} risultati
                        </p>

                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={pagination.current_page <= 1 || loading}
                                onClick={() => setPage((current) => Math.max(1, current - 1))}
                            >
                                <ChevronLeft size={15} />
                                Precedente
                            </Button>

                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={
                                    pagination.current_page >= pagination.last_page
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
            ) : null}
        </section>
    )
}
