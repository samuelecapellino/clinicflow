import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { isAxiosError } from 'axios'
import {
    AlertCircle,
    Building2,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock3,
    DoorOpen,
    HardDrive,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    Wrench,
} from 'lucide-react'

import {
    getRooms,
    getEquipments,
    getEquipmentMaintenances,
    updateRoomStatus,
    updateEquipmentStatus,
    updateEquipmentMaintenanceStatus,
} from '../services/resourceService'

import type {
    Room,
    Equipment,
    EquipmentStatus,
    EquipmentMaintenance,
    EquipmentMaintenanceStatus,
    EquipmentMaintenanceType,
    PaginatedResourceResponse,
} from '../types/resources'

import { RoomFormModal } from '../components/RoomFormModal'
import { EquipmentFormModal } from '../components/EquipmentFormModal'
import { MaintenanceFormModal } from '../components/MaintenanceFormModal'

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

type ResourceSection = 'rooms' | 'equipment' | 'maintenance'

type RoomDirectory = PaginatedResourceResponse<Room>
type EquipmentDirectory = PaginatedResourceResponse<Equipment>
type MaintenanceDirectory = PaginatedResourceResponse<EquipmentMaintenance>

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

const statusLabels: Record<EquipmentStatus, string> = {
    operational: 'Operativa',
    maintenance: 'In manutenzione',
    out_of_service: 'Fuori servizio',
    retired: 'Ritirata',
}

const maintenanceStatusLabels: Record<
    EquipmentMaintenanceStatus,
    string
> = {
    reported: 'Segnalato',
    scheduled: 'Programmato',
    in_progress: 'In corso',
    completed: 'Completato',
    cancelled: 'Annullato',
}

const maintenanceTypeLabels: Record<
    EquipmentMaintenanceType,
    string
> = {
    preventive: 'Preventiva',
    breakdown: 'Guasto',
    repair: 'Riparazione',
    inspection: 'Ispezione',
}

const equipmentStatusStyles: Record<EquipmentStatus, string> = {
    operational: 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200',
    maintenance: 'border-amber-300/20 bg-amber-400/10 text-amber-200',
    out_of_service: 'border-rose-300/20 bg-rose-400/10 text-rose-200',
    retired: 'border-slate-300/20 bg-slate-400/10 text-slate-300',
}

const maintenanceStatusStyles: Record<
    EquipmentMaintenanceStatus,
    string
> = {
    reported: 'border-rose-300/20 bg-rose-400/10 text-rose-200',
    scheduled: 'border-blue-300/20 bg-blue-400/10 text-blue-200',
    in_progress: 'border-amber-300/20 bg-amber-400/10 text-amber-200',
    completed: 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200',
    cancelled: 'border-slate-300/20 bg-slate-400/10 text-slate-300',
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



function formatDateTime(
    value: string | null | undefined,
    timezone: string,
): string {
    if (!value) {
        return '—'
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return '—'
    }

    return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: timezone,
    }).format(date)
}

function formatCurrency(value: number | string | null): string {
    if (value === null || value === undefined || value === '') {
        return '—'
    }

    const amount = Number(value)

    if (!Number.isFinite(amount)) {
        return '—'
    }

    return new Intl.NumberFormat('it-IT', {
        style: 'currency',
        currency: 'EUR',
    }).format(amount)
}

function getEquipmentNextStatuses(
    status: EquipmentStatus,
): EquipmentStatus[] {
    switch (status) {
        case 'operational':
            return ['out_of_service', 'retired']

        case 'out_of_service':
            return ['operational', 'retired']

        case 'maintenance':
        case 'retired':
            return []
    }
}

function getMaintenanceNextStatuses(
    maintenance: EquipmentMaintenance,
): EquipmentMaintenanceStatus[] {
    switch (maintenance.status) {
        case 'reported':
            return [
                ...(maintenance.end_at ? ['scheduled' as const] : []),
                'in_progress',
                'completed',
                'cancelled',
            ]

        case 'scheduled':
            return [
                'in_progress',
                'completed',
                'cancelled',
            ]

        case 'in_progress':
            return [
                'completed',
                'cancelled',
            ]

        case 'completed':
        case 'cancelled':
            return []
    }
}

function PaginationControls({
    currentPage,
    lastPage,
    onPageChange,
}: {
    currentPage: number
    lastPage: number
    onPageChange: (page: number) => void
}) {
    if (lastPage <= 1) {
        return null
    }

    return (
        <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-4">
            <p className="text-xs text-content-subtle">
                Pagina <span className="font-semibold text-content">{currentPage}</span>
                {' '}di{' '}
                <span className="font-semibold text-content">{lastPage}</span>
            </p>

            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => onPageChange(currentPage - 1)}
                    disabled={currentPage <= 1}
                    aria-label="Pagina precedente"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-content-muted transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                >
                    <ChevronLeft size={17} />
                </button>

                <button
                    type="button"
                    onClick={() => onPageChange(currentPage + 1)}
                    disabled={currentPage >= lastPage}
                    aria-label="Pagina successiva"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-content-muted transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                >
                    <ChevronRight size={17} />
                </button>
            </div>
        </div>
    )
}

function SectionTab({
    active,
    icon,
    label,
    onClick,
}: {
    active: boolean
    icon: ReactNode
    label: string
    onClick: () => void
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            className={`
                flex min-h-11 items-center gap-2 rounded-xl px-4 py-2
                text-xs font-semibold transition
                ${active
                    ? 'border border-white/20 bg-gradient-to-r from-violet-300/25 to-cyan-300/15 text-white shadow-sm'
                    : 'border border-transparent text-content-muted hover:bg-white/10 hover:text-white'
                }
            `}
        >
            {icon}
            {label}
        </button>
    )
}

export function ResourcesPage() {
    const timezone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid'

    const [section, setSection] =
        useState<ResourceSection>('rooms')

    const [roomsDirectory, setRoomsDirectory] =
        useState<RoomDirectory | null>(null)

    const [equipmentDirectory, setEquipmentDirectory] =
        useState<EquipmentDirectory | null>(null)

    const [maintenanceDirectory, setMaintenanceDirectory] =
        useState<MaintenanceDirectory | null>(null)

    const [loading, setLoading] = useState(true)
    const [supportLoading, setSupportLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)

    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')

    const [statusFilter, setStatusFilter] = useState('all')
    const [maintenanceTypeFilter, setMaintenanceTypeFilter] =
        useState('all')

    const [page, setPage] = useState(1)
    const [refreshKey, setRefreshKey] = useState(0)

    const [showRoomForm, setShowRoomForm] = useState(false)
    const [editingRoom, setEditingRoom] = useState<Room | null>(null)

    const [showEquipmentForm, setShowEquipmentForm] = useState(false)
    const [editingEquipment, setEditingEquipment] =
        useState<Equipment | null>(null)
    const [roomOptions, setRoomOptions] = useState<Room[]>([])

    const [showMaintenanceForm, setShowMaintenanceForm] = useState(false)
    const [editingMaintenance, setEditingMaintenance] =
        useState<EquipmentMaintenance | null>(null)
    const [equipmentOptions, setEquipmentOptions] =
        useState<Equipment[]>([])

    const [busyAction, setBusyAction] = useState<string | null>(null)

    /*
     * Debounce search for rooms and equipment.
     */
    useEffect(() => {
        const timeout = window.setTimeout(() => {
            setSearch(searchInput.trim())
            setPage(1)
        }, 350)

        return () => window.clearTimeout(timeout)
    }, [searchInput])

    /*
     * Load the active directory using server-side pagination.
     */
    useEffect(() => {
        let active = true

        async function loadDirectory() {
            setLoading(true)
            setError(null)

            try {
                if (section === 'rooms') {
                    const response = await getRooms({
                        search: search || undefined,
                        status: statusFilter,
                        page,
                        per_page: 15,
                    })

                    if (active) {
                        setRoomsDirectory(response)
                    }
                }

                if (section === 'equipment') {
                    const response = await getEquipments({
                        search: search || undefined,
                        status: statusFilter,
                        page,
                        per_page: 15,
                    })

                    if (active) {
                        setEquipmentDirectory(response)
                    }
                }

                if (section === 'maintenance') {
                    const response = await getEquipmentMaintenances({
                        status: statusFilter,
                        type: maintenanceTypeFilter,
                        page,
                        per_page: 15,
                    })

                    if (active) {
                        setMaintenanceDirectory(response)
                    }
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

        void loadDirectory()

        return () => {
            active = false
        }
    }, [
        section,
        search,
        statusFilter,
        maintenanceTypeFilter,
        page,
        refreshKey,
    ])

    function refreshDirectory() {
        setRefreshKey((current) => current + 1)
    }

    function switchSection(nextSection: ResourceSection) {
        setSection(nextSection)
        setPage(1)
        setSearchInput('')
        setSearch('')
        setStatusFilter('all')
        setMaintenanceTypeFilter('all')
        setError(null)
        setSuccess(null)
    }

    function handlePageChange(nextPage: number) {
        setPage(Math.max(1, nextPage))
    }

    function closeRoomForm() {
        setShowRoomForm(false)
        setEditingRoom(null)
    }

    function handleRoomSaved() {
        closeRoomForm()
        setSuccess(
            editingRoom
                ? 'Sala aggiornata correttamente.'
                : 'Sala creata correttamente.',
        )
        refreshDirectory()
    }

    async function openEquipmentForm(equipment?: Equipment | null) {
        setError(null)
        setSuccess(null)
        setSupportLoading(true)

        try {
            const response = await getRooms({
                status: 'all',
                per_page: 100,
            })

            setRoomOptions(response.data)
            setEditingEquipment(equipment ?? null)
            setShowEquipmentForm(true)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSupportLoading(false)
        }
    }

    function closeEquipmentForm() {
        setShowEquipmentForm(false)
        setEditingEquipment(null)
    }

    function handleEquipmentSaved() {
        closeEquipmentForm()
        setSuccess(
            editingEquipment
                ? 'Attrezzatura aggiornata correttamente.'
                : 'Attrezzatura registrata correttamente.',
        )
        refreshDirectory()
    }

    async function openMaintenanceForm(
        maintenance?: EquipmentMaintenance | null,
    ) {
        setError(null)
        setSuccess(null)
        setSupportLoading(true)

        try {
            const response = await getEquipments({
                status: 'all',
                per_page: 100,
            })

            setEquipmentOptions(response.data)
            setEditingMaintenance(maintenance ?? null)
            setShowMaintenanceForm(true)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSupportLoading(false)
        }
    }

    function closeMaintenanceForm() {
        setShowMaintenanceForm(false)
        setEditingMaintenance(null)
    }

    function handleMaintenanceSaved() {
        closeMaintenanceForm()
        setSuccess(
            editingMaintenance
                ? 'Intervento aggiornato correttamente.'
                : 'Intervento registrato correttamente.',
        )
        refreshDirectory()
    }

    async function handleRoomStatusChange(room: Room) {
        const nextStatus = !room.is_active

        const confirmed = window.confirm(
            nextStatus
                ? `Vuoi riattivare la sala ${room.name}?`
                : `Vuoi disattivare la sala ${room.name}?`,
        )

        if (!confirmed) {
            return
        }

        setError(null)
        setSuccess(null)
        setBusyAction(`room-${room.id}`)

        try {
            const response = await updateRoomStatus(
                room.id,
                nextStatus,
            )

            setSuccess(response.message)
            refreshDirectory()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setBusyAction(null)
        }
    }

    async function handleEquipmentStatusChange(
        equipment: Equipment,
        nextStatus: EquipmentStatus,
    ) {
        const confirmed = window.confirm(
            `Vuoi cambiare lo stato di ${equipment.name} in "${statusLabels[nextStatus]}"?`,
        )

        if (!confirmed) {
            return
        }

        setError(null)
        setSuccess(null)
        setBusyAction(`equipment-${equipment.id}`)

        try {
            const response = await updateEquipmentStatus(
                equipment.id,
                nextStatus,
            )

            setSuccess(response.message)
            refreshDirectory()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setBusyAction(null)
        }
    }

    async function handleMaintenanceStatusChange(
        maintenance: EquipmentMaintenance,
        nextStatus: EquipmentMaintenanceStatus,
    ) {
        const confirmed = window.confirm(
            nextStatus === 'cancelled'
                ? `Vuoi annullare l'intervento "${maintenance.title}"?`
                : `Vuoi portare l'intervento "${maintenance.title}" nello stato "${maintenanceStatusLabels[nextStatus]}"?`,
        )

        if (!confirmed) {
            return
        }

        setError(null)
        setSuccess(null)
        setBusyAction(`maintenance-${maintenance.id}`)

        try {
            const response = await updateEquipmentMaintenanceStatus(
                maintenance.id,
                nextStatus,
            )

            setSuccess(response.message)
            refreshDirectory()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setBusyAction(null)
        }
    }

    const rooms = roomsDirectory?.data ?? []
    const equipments = equipmentDirectory?.data ?? []
    const maintenances = maintenanceDirectory?.data ?? []

    return (
        <section className="space-y-6">
            {/* Page heading */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">
                        ClinicFlow / Organizzazione studio
                    </p>

                    <h1 className="mt-2 text-2xl font-bold tracking-tight text-content sm:text-3xl">
                        Sale e attrezzature
                    </h1>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
                        Gestisci gli ambienti operativi, le attrezzature condivise
                        e gli interventi di manutenzione dello studio.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={refreshDirectory}
                    disabled={loading}
                    className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl border border-white/10 bg-white/[0.045] px-4 py-2 text-xs font-semibold text-content-muted transition hover:bg-white/10 hover:text-content disabled:opacity-50 sm:self-auto"
                >
                    <RefreshCw
                        size={15}
                        className={loading ? 'animate-spin' : ''}
                    />
                    Aggiorna
                </button>
            </div>

            {/* Feedback */}
            {success && (
                <div className="flex items-start gap-3 rounded-xl border border-emerald-300/20 bg-emerald-400/[0.08] p-4">
                    <CheckCircle2
                        size={18}
                        className="mt-0.5 shrink-0 text-emerald-300"
                    />

                    <p className="flex-1 text-sm leading-6 text-emerald-100">
                        {success}
                    </p>

                    <button
                        type="button"
                        onClick={() => setSuccess(null)}
                        aria-label="Chiudi messaggio"
                        className="text-emerald-200/70 hover:text-emerald-100"
                    >
                        ×
                    </button>
                </div>
            )}

            {error && (
                <div className="flex items-start gap-3 rounded-xl border border-rose-300/20 bg-rose-400/[0.08] p-4">
                    <AlertCircle
                        size={18}
                        className="mt-0.5 shrink-0 text-rose-300"
                    />

                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-rose-100">
                            Operazione non completata
                        </p>

                        <p className="mt-1 text-sm leading-6 text-rose-200/80">
                            {error}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => setError(null)}
                        aria-label="Chiudi messaggio"
                        className="text-rose-200/70 hover:text-rose-100"
                    >
                        ×
                    </button>
                </div>
            )}

            {/* Internal navigation */}
            <div className="glass-panel flex flex-wrap gap-2 rounded-2xl p-2">
                <SectionTab
                    active={section === 'rooms'}
                    icon={<Building2 size={16} />}
                    label="Sale"
                    onClick={() => switchSection('rooms')}
                />

                <SectionTab
                    active={section === 'equipment'}
                    icon={<HardDrive size={16} />}
                    label="Attrezzature"
                    onClick={() => switchSection('equipment')}
                />

                <SectionTab
                    active={section === 'maintenance'}
                    icon={<Wrench size={16} />}
                    label="Manutenzioni"
                    onClick={() => switchSection('maintenance')}
                />
            </div>

            {/* Directory toolbar */}
            <div className="glass-panel space-y-4 rounded-2xl p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-base font-bold text-content">
                            {section === 'rooms'
                                ? 'Anagrafica sale'
                                : section === 'equipment'
                                    ? 'Catalogo attrezzature'
                                    : 'Registro manutenzioni'}
                        </h2>

                        <p className="mt-1 text-xs text-content-subtle">
                            {section === 'rooms'
                                ? 'Gestisci gli ambienti e la loro disponibilità.'
                                : section === 'equipment'
                                    ? 'Consulta le risorse e il relativo stato operativo.'
                                    : 'Consulta gli interventi e aggiorna il loro avanzamento.'}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            if (section === 'rooms') {
                                setEditingRoom(null)
                                setShowRoomForm(true)
                            } else if (section === 'equipment') {
                                void openEquipmentForm(null)
                            } else {
                                void openMaintenanceForm(null)
                            }
                        }}
                        disabled={supportLoading}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-950/20 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-50"
                    >
                        <Plus size={16} />

                        {supportLoading
                            ? 'Caricamento...'
                            : section === 'rooms'
                                ? 'Nuova sala'
                                : section === 'equipment'
                                    ? 'Nuova attrezzatura'
                                    : 'Nuovo intervento'}
                    </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {section !== 'maintenance' ? (
                        <label className="relative block">
                            <Search
                                size={17}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle"
                            />

                            <input
                                type="search"
                                value={searchInput}
                                onChange={(event) => setSearchInput(event.target.value)}
                                placeholder={
                                    section === 'rooms'
                                        ? 'Cerca per nome, codice o tipologia...'
                                        : 'Cerca per nome, codice, categoria o marca...'
                                }
                                className={`${inputClass} pl-10`}
                            />
                        </label>
                    ) : (
                        <label className="block">
                            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-content-subtle">
                                Tipologia intervento
                            </span>

                            <select
                                value={maintenanceTypeFilter}
                                onChange={(event) => {
                                    setMaintenanceTypeFilter(event.target.value)
                                    setPage(1)
                                }}
                                className={inputClass}
                            >
                                <option value="all">Tutte le tipologie</option>
                                <option value="preventive">Preventiva</option>
                                <option value="breakdown">Guasto</option>
                                <option value="repair">Riparazione</option>
                                <option value="inspection">Ispezione</option>
                            </select>
                        </label>
                    )}

                    <label className="block">
                        <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-content-subtle">
                            {section === 'rooms'
                                ? 'Stato sala'
                                : 'Stato'}
                        </span>

                        <select
                            value={statusFilter}
                            onChange={(event) => {
                                setStatusFilter(event.target.value)
                                setPage(1)
                            }}
                            className={inputClass}
                        >
                            <option value="all">Tutti gli stati</option>

                            {section === 'rooms' && (
                                <>
                                    <option value="active">Attive</option>
                                    <option value="inactive">Disattivate</option>
                                </>
                            )}

                            {section === 'equipment' && (
                                <>
                                    <option value="operational">Operative</option>
                                    <option value="maintenance">In manutenzione</option>
                                    <option value="out_of_service">Fuori servizio</option>
                                    <option value="retired">Ritirate</option>
                                </>
                            )}

                            {section === 'maintenance' && (
                                <>
                                    <option value="reported">Segnalate</option>
                                    <option value="scheduled">Programmate</option>
                                    <option value="in_progress">In corso</option>
                                    <option value="completed">Completate</option>
                                    <option value="cancelled">Annullate</option>
                                </>
                            )}
                        </select>
                    </label>
                </div>

                {section === 'maintenance' && (
                    <p className="text-[11px] text-content-subtle">
                        Le manutenzioni programmate non possono sovrapporsi
                        ad altri interventi o agli appuntamenti che utilizzano
                        la stessa attrezzatura.
                    </p>
                )}
            </div>

            {/* Loading */}
            {loading && (
                <div className="glass-panel flex min-h-40 flex-col items-center justify-center rounded-2xl p-8 text-center">
                    <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />

                    <p className="mt-4 text-sm font-semibold text-content">
                        Caricamento dati
                    </p>

                    <p className="mt-1 text-xs text-content-subtle">
                        Stiamo recuperando le informazioni dello studio.
                    </p>
                </div>
            )}

            {/* Rooms directory */}
            {!loading && section === 'rooms' && (
                <div className="glass-panel overflow-hidden rounded-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                        <div>
                            <p className="text-sm font-bold text-content">
                                Sale registrate
                            </p>

                            <p className="mt-1 text-xs text-content-subtle">
                                {roomsDirectory?.total ?? 0} risultati
                            </p>
                        </div>

                        <span className="inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-400/10 px-3 py-1.5 text-[11px] font-semibold text-violet-200">
                            <DoorOpen size={13} />
                            Ambienti operativi
                        </span>
                    </div>

                    {rooms.length === 0 ? (
                        <div className="px-5 py-14 text-center">
                            <Building2
                                size={30}
                                className="mx-auto text-content-subtle"
                            />

                            <p className="mt-3 text-sm font-semibold text-content">
                                Nessuna sala trovata
                            </p>

                            <p className="mt-1 text-xs text-content-subtle">
                                Registra una sala oppure modifica i filtri di ricerca.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[760px] text-left">
                                <thead>
                                    <tr className="border-b border-white/10 text-[10px] uppercase tracking-wide text-content-subtle">
                                        <th className="px-5 py-3 font-semibold">Sala</th>
                                        <th className="px-4 py-3 font-semibold">Tipologia</th>
                                        <th className="px-4 py-3 font-semibold">Piano</th>
                                        <th className="px-4 py-3 font-semibold">Capacità</th>
                                        <th className="px-4 py-3 font-semibold">Appuntamenti attivi</th>
                                        <th className="px-4 py-3 font-semibold">Stato</th>
                                        <th className="px-5 py-3 text-right font-semibold">Azioni</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {rooms.map((room) => (
                                        <tr
                                            key={room.id}
                                            className="border-b border-white/[0.06] last:border-0 transition hover:bg-white/[0.025]"
                                        >
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-300/15 bg-violet-400/10 text-violet-200">
                                                        <DoorOpen size={18} />
                                                    </div>

                                                    <div className="min-w-0">
                                                        <p className="truncate text-sm font-semibold text-content">
                                                            {room.name}
                                                        </p>

                                                        <p className="mt-1 text-[11px] text-content-subtle">
                                                            Codice: {room.code}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-4 py-4 text-xs text-content-muted">
                                                {room.type || '—'}
                                            </td>

                                            <td className="px-4 py-4 text-xs text-content-muted">
                                                {room.floor || '—'}
                                            </td>

                                            <td className="px-4 py-4 text-xs tabular-nums text-content">
                                                {room.capacity}
                                            </td>

                                            <td className="px-4 py-4 text-xs tabular-nums text-content">
                                                {room.active_appointments_count ?? 0}
                                            </td>

                                            <td className="px-4 py-4">
                                                <span
                                                    className={`
                                                        inline-flex rounded-full border px-2.5 py-1
                                                        text-[10px] font-semibold
                                                        ${room.is_active
                                                            ? 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200'
                                                            : 'border-slate-300/20 bg-slate-400/10 text-slate-300'
                                                        }
                                                    `}
                                                >
                                                    {room.is_active ? 'Attiva' : 'Disattivata'}
                                                </span>
                                            </td>

                                            <td className="px-5 py-4">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingRoom(room)
                                                            setShowRoomForm(true)
                                                        }}
                                                        aria-label={`Modifica ${room.name}`}
                                                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-content-muted transition hover:border-violet-300/20 hover:bg-violet-400/10 hover:text-violet-100"
                                                    >
                                                        <Pencil size={15} />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => void handleRoomStatusChange(room)}
                                                        disabled={busyAction === `room-${room.id}`}
                                                        aria-label={room.is_active
                                                            ? `Disattiva ${room.name}`
                                                            : `Riattiva ${room.name}`}
                                                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-content-muted transition hover:bg-white/10 hover:text-content disabled:opacity-40"
                                                    >
                                                        <RefreshCw
                                                            size={15}
                                                            className={
                                                                busyAction === `room-${room.id}`
                                                                    ? 'animate-spin'
                                                                    : ''
                                                            }
                                                        />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="p-5">
                        <PaginationControls
                            currentPage={roomsDirectory?.current_page ?? 1}
                            lastPage={roomsDirectory?.last_page ?? 1}
                            onPageChange={handlePageChange}
                        />
                    </div>
                </div>
            )}

            {/* Equipment directory */}
            {!loading && section === 'equipment' && (
                <div className="glass-panel overflow-hidden rounded-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                        <div>
                            <p className="text-sm font-bold text-content">
                                Attrezzature registrate
                            </p>

                            <p className="mt-1 text-xs text-content-subtle">
                                {equipmentDirectory?.total ?? 0} risultati
                            </p>
                        </div>

                        <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/15 bg-cyan-400/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-200">
                            <HardDrive size={13} />
                            Risorse condivise
                        </span>
                    </div>

                    {equipments.length === 0 ? (
                        <div className="px-5 py-14 text-center">
                            <HardDrive
                                size={30}
                                className="mx-auto text-content-subtle"
                            />

                            <p className="mt-3 text-sm font-semibold text-content">
                                Nessuna attrezzatura trovata
                            </p>

                            <p className="mt-1 text-xs text-content-subtle">
                                Registra una risorsa oppure modifica i filtri di ricerca.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[900px] text-left">
                                <thead>
                                    <tr className="border-b border-white/10 text-[10px] uppercase tracking-wide text-content-subtle">
                                        <th className="px-5 py-3 font-semibold">Attrezzatura</th>
                                        <th className="px-4 py-3 font-semibold">Categoria</th>
                                        <th className="px-4 py-3 font-semibold">Sala</th>
                                        <th className="px-4 py-3 font-semibold">Marca / Modello</th>
                                        <th className="px-4 py-3 font-semibold">Appuntamenti futuri</th>
                                        <th className="px-4 py-3 font-semibold">Stato</th>
                                        <th className="px-5 py-3 text-right font-semibold">Azioni</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {equipments.map((equipment) => {
                                        const nextStatuses = getEquipmentNextStatuses(
                                            equipment.status,
                                        )

                                        return (
                                            <tr
                                                key={equipment.id}
                                                className="border-b border-white/[0.06] last:border-0 transition hover:bg-white/[0.025]"
                                            >
                                                <td className="px-5 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-300/15 bg-cyan-400/10 text-cyan-200">
                                                            <HardDrive size={18} />
                                                        </div>

                                                        <div className="min-w-0">
                                                            <p className="truncate text-sm font-semibold text-content">
                                                                {equipment.name}
                                                            </p>

                                                            <p className="mt-1 text-[11px] text-content-subtle">
                                                                {equipment.code}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>

                                                <td className="px-4 py-4 text-xs text-content-muted">
                                                    {equipment.category}
                                                </td>

                                                <td className="px-4 py-4 text-xs text-content-muted">
                                                    {equipment.room?.name || 'Non assegnata'}
                                                </td>

                                                <td className="px-4 py-4 text-xs text-content-muted">
                                                    {[equipment.brand, equipment.model]
                                                        .filter(Boolean)
                                                        .join(' · ') || '—'}
                                                </td>

                                                <td className="px-4 py-4 text-xs tabular-nums text-content">
                                                    {equipment.upcoming_appointments_count ?? 0}
                                                </td>

                                                <td className="px-4 py-4">
                                                    <span
                                                        className={`
                                                            inline-flex whitespace-nowrap rounded-full border px-2.5 py-1
                                                            text-[10px] font-semibold
                                                            ${equipmentStatusStyles[equipment.status]}
                                                        `}
                                                    >
                                                        {statusLabels[equipment.status]}
                                                    </span>

                                                    {(equipment.active_maintenances_count ?? 0) > 0 && (
                                                        <p className="mt-1 text-[10px] text-amber-200/80">
                                                            {equipment.active_maintenances_count} interventi attivi
                                                        </p>
                                                    )}
                                                </td>

                                                <td className="px-5 py-4">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => void openEquipmentForm(equipment)}
                                                            disabled={supportLoading}
                                                            aria-label={`Modifica ${equipment.name}`}
                                                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-content-muted transition hover:border-violet-300/20 hover:bg-violet-400/10 hover:text-violet-100 disabled:opacity-40"
                                                        >
                                                            <Pencil size={15} />
                                                        </button>

                                                        {nextStatuses.map((nextStatus) => (
                                                            <button
                                                                key={nextStatus}
                                                                type="button"
                                                                onClick={() => void handleEquipmentStatusChange(
                                                                    equipment,
                                                                    nextStatus,
                                                                )}
                                                                disabled={busyAction === `equipment-${equipment.id}`}
                                                                title={`Imposta: ${statusLabels[nextStatus]}`}
                                                                className="min-h-9 rounded-lg border border-white/10 px-2.5 text-[10px] font-semibold text-content-muted transition hover:bg-white/10 hover:text-content disabled:opacity-40"
                                                            >
                                                                {nextStatus === 'operational'
                                                                    ? 'Riattiva'
                                                                    : nextStatus === 'out_of_service'
                                                                        ? 'Fuori servizio'
                                                                        : 'Ritira'}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="p-5">
                        <PaginationControls
                            currentPage={equipmentDirectory?.current_page ?? 1}
                            lastPage={equipmentDirectory?.last_page ?? 1}
                            onPageChange={handlePageChange}
                        />
                    </div>
                </div>
            )}

            {/* Maintenance directory */}
            {!loading && section === 'maintenance' && (
                <div className="glass-panel overflow-hidden rounded-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                        <div>
                            <p className="text-sm font-bold text-content">
                                Interventi registrati
                            </p>

                            <p className="mt-1 text-xs text-content-subtle">
                                {maintenanceDirectory?.total ?? 0} risultati
                            </p>
                        </div>

                        <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/15 bg-amber-400/10 px-3 py-1.5 text-[11px] font-semibold text-amber-200">
                            <Wrench size={13} />
                            Storico interventi
                        </span>
                    </div>

                    {maintenances.length === 0 ? (
                        <div className="px-5 py-14 text-center">
                            <Wrench
                                size={30}
                                className="mx-auto text-content-subtle"
                            />

                            <p className="mt-3 text-sm font-semibold text-content">
                                Nessun intervento trovato
                            </p>

                            <p className="mt-1 text-xs text-content-subtle">
                                Registra una manutenzione oppure modifica i filtri.
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-white/[0.06]">
                            {maintenances.map((maintenance) => {
                                const nextStatuses = getMaintenanceNextStatuses(
                                    maintenance,
                                )

                                const canEdit = [
                                    'reported',
                                    'scheduled',
                                ].includes(maintenance.status)

                                return (
                                    <article
                                        key={maintenance.id}
                                        className="space-y-4 p-5 transition hover:bg-white/[0.02]"
                                    >
                                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                            <div className="flex min-w-0 items-start gap-3">
                                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-300/15 bg-amber-400/10 text-amber-200">
                                                    {maintenance.type === 'breakdown'
                                                        ? <AlertCircle size={19} />
                                                        : <Wrench size={19} />}
                                                </div>

                                                <div className="min-w-0">
                                                    <h3 className="text-sm font-bold text-content">
                                                        {maintenance.title}
                                                    </h3>

                                                    <p className="mt-1 text-xs text-content-muted">
                                                        {maintenance.equipment.name}
                                                        {' · '}
                                                        {maintenance.equipment.code}
                                                    </p>

                                                    <div className="mt-2 flex flex-wrap items-center gap-2">
                                                        <span className="rounded-full border border-white/10 bg-white/[0.045] px-2.5 py-1 text-[10px] font-medium text-content-muted">
                                                            {maintenanceTypeLabels[maintenance.type]}
                                                        </span>

                                                        <span
                                                            className={`
                                                                rounded-full border px-2.5 py-1
                                                                text-[10px] font-semibold
                                                                ${maintenanceStatusStyles[maintenance.status]}
                                                            `}
                                                        >
                                                            {maintenanceStatusLabels[maintenance.status]}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                                                {canEdit && (
                                                    <button
                                                        type="button"
                                                        onClick={() => void openMaintenanceForm(maintenance)}
                                                        disabled={supportLoading}
                                                        className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-[11px] font-semibold text-content-muted transition hover:bg-white/10 hover:text-content disabled:opacity-40"
                                                    >
                                                        <Pencil size={13} />
                                                        Modifica
                                                    </button>
                                                )}

                                                {nextStatuses.map((nextStatus) => (
                                                    <button
                                                        key={nextStatus}
                                                        type="button"
                                                        onClick={() => void handleMaintenanceStatusChange(
                                                            maintenance,
                                                            nextStatus,
                                                        )}
                                                        disabled={busyAction === `maintenance-${maintenance.id}`}
                                                        className="min-h-9 rounded-lg border border-white/10 px-3 py-2 text-[11px] font-semibold text-content-muted transition hover:border-violet-300/20 hover:bg-violet-400/10 hover:text-content disabled:opacity-40"
                                                    >
                                                        {nextStatus === 'scheduled'
                                                            ? 'Programma'
                                                            : nextStatus === 'in_progress'
                                                                ? 'Avvia'
                                                                : nextStatus === 'completed'
                                                                    ? 'Completa'
                                                                    : 'Annulla'}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        {maintenance.description && (
                                            <p className="pl-14 text-xs leading-5 text-content-muted">
                                                {maintenance.description}
                                            </p>
                                        )}

                                        <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 sm:grid-cols-4">
                                            <div>
                                                <p className="text-[10px] uppercase tracking-wide text-content-subtle">
                                                    Inizio
                                                </p>

                                                <p className="mt-1 text-xs font-medium text-content">
                                                    {formatDateTime(maintenance.start_at, timezone)}
                                                </p>
                                            </div>

                                            <div>
                                                <p className="text-[10px] uppercase tracking-wide text-content-subtle">
                                                    Fine
                                                </p>

                                                <p className="mt-1 text-xs font-medium text-content">
                                                    {formatDateTime(maintenance.end_at, timezone)}
                                                </p>
                                            </div>

                                            <div>
                                                <p className="text-[10px] uppercase tracking-wide text-content-subtle">
                                                    Tecnico / Fornitore
                                                </p>

                                                <p className="mt-1 truncate text-xs font-medium text-content">
                                                    {maintenance.technician_name
                                                        || maintenance.vendor_name
                                                        || '—'}
                                                </p>
                                            </div>

                                            <div>
                                                <p className="text-[10px] uppercase tracking-wide text-content-subtle">
                                                    Costo
                                                </p>

                                                <p className="mt-1 text-xs font-semibold tabular-nums text-content">
                                                    {formatCurrency(maintenance.cost)}
                                                </p>
                                            </div>
                                        </div>

                                        {maintenance.completed_at && (
                                            <p className="flex items-center gap-2 text-[11px] text-emerald-200/80">
                                                <CheckCircle2 size={13} />
                                                Completato il {formatDateTime(
                                                    maintenance.completed_at,
                                                    timezone,
                                                )}
                                            </p>
                                        )}
                                    </article>
                                )
                            })}
                        </div>
                    )}

                    <div className="p-5">
                        <PaginationControls
                            currentPage={maintenanceDirectory?.current_page ?? 1}
                            lastPage={maintenanceDirectory?.last_page ?? 1}
                            onPageChange={handlePageChange}
                        />
                    </div>
                </div>
            )}

            {/* Operational note */}
            {section === 'equipment' && (
                <div className="flex items-start gap-3 rounded-xl border border-cyan-300/15 bg-cyan-400/[0.045] p-4">
                    <Clock3
                        size={17}
                        className="mt-0.5 shrink-0 text-cyan-200"
                    />

                    <p className="text-xs leading-5 text-content-muted">
                        Le attrezzature in manutenzione sono gestite dagli interventi.
                        Per renderle nuovamente operative, completa l’intervento e
                        utilizza l’azione di riattivazione quando non ci sono più
                        manutenzioni attive.
                    </p>
                </div>
            )}

            {/* Forms */}
            {showRoomForm && (
                <RoomFormModal
                    room={editingRoom}
                    onClose={closeRoomForm}
                    onSaved={handleRoomSaved}
                />
            )}

            {showEquipmentForm && (
                <EquipmentFormModal
                    equipment={editingEquipment}
                    rooms={roomOptions}
                    onClose={closeEquipmentForm}
                    onSaved={handleEquipmentSaved}
                />
            )}

            {showMaintenanceForm && (
                <MaintenanceFormModal
                    maintenance={editingMaintenance}
                    equipments={equipmentOptions}
                    timezone={timezone}
                    onClose={closeMaintenanceForm}
                    onSaved={handleMaintenanceSaved}
                />
            )}
        </section>
    )
}