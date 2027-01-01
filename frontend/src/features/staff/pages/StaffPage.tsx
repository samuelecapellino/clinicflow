import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import {
    Ban,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock3,
    Mail,
    Pencil,
    Plus,
    RefreshCw,
    RotateCcw,
    Search,
    Send,
    Stethoscope,
    UserRound,
    Users,
    XCircle,
} from 'lucide-react'

import { Button } from '../../../components/ui/button'
import { Badge } from '../../../components/ui/badge'

import { StaffFormModal } from '../components/StaffFormModal'
import { StaffInvitationModal } from '../components/StaffInvitationModal'

import {
    getStaff,
    getStaffInvitations,
    getStaffMember,
    getStaffRoles,
    revokeStaffInvitation,
    updateStaffStatus,
} from '../services/staffService'

import type {
    PaginationResponse,
    StaffInvitation,
    StaffInvitationDirectoryResponse,
    StaffInvitationStatus,
    StaffMember,
    StaffRole,
    StaffStatus,
} from '../types/staff'

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

type StaffView = 'staff' | 'invitations'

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

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return '—'
    }

    return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    }).format(date)
}

function getStaffName(staff: StaffMember): string {
    const profileName = [
        staff.first_name,
        staff.last_name,
    ]
        .filter(Boolean)
        .join(' ')
        .trim()

    return profileName || staff.account_name || staff.email || 'Collaboratore'
}

function getStaffStatusVariant(
    status: StaffStatus,
): 'success' | 'warning' {
    return status === 'active' ? 'success' : 'warning'
}

function getInvitationStatusVariant(
    status: StaffInvitationStatus,
): 'success' | 'warning' | 'danger' | 'neutral' {
    switch (status) {
        case 'accepted':
            return 'success'

        case 'pending':
            return 'warning'

        case 'expired':
            return 'danger'

        case 'revoked':
            return 'neutral'
    }
}

function getInvitationStatusLabel(
    status: StaffInvitationStatus,
): string {
    switch (status) {
        case 'accepted':
            return 'Accettato'

        case 'pending':
            return 'In attesa'

        case 'expired':
            return 'Scaduto'

        case 'revoked':
            return 'Revocato'
    }
}

export function StaffPage() {
    const [view, setView] = useState<StaffView>('staff')

    const [staffDirectory, setStaffDirectory] =
        useState<PaginationResponse<StaffMember> | null>(null)

    const [invitationDirectory, setInvitationDirectory] =
        useState<StaffInvitationDirectoryResponse | null>(null)

    const [roles, setRoles] = useState<StaffRole[]>([])

    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)

    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')

    const [staffStatus, setStaffStatus] =
        useState<'all' | StaffStatus>('all')

    const [staffRole, setStaffRole] = useState('')

    const [invitationStatus, setInvitationStatus] =
        useState<'all' | StaffInvitationStatus>('all')

    const [page, setPage] = useState(1)
    const [refreshKey, setRefreshKey] = useState(0)

    const [editingStaff, setEditingStaff] =
        useState<StaffMember | null>(null)

    const [showInvitationModal, setShowInvitationModal] =
        useState(false)

    /*
     * Load assignable tenant roles.
     */
    useEffect(() => {
        let active = true

        async function loadRoles() {
            try {
                const response = await getStaffRoles()

                if (active) {
                    setRoles(response.roles)
                }
            } catch (requestError: unknown) {
                if (active) {
                    setError(getErrorMessage(requestError))
                }
            }
        }

        void loadRoles()

        return () => {
            active = false
        }
    }, [])

    /*
     * Debounce directory search.
     */
    useEffect(() => {
        const timeout = window.setTimeout(() => {
            setSearch(searchInput.trim())
            setPage(1)
        }, 350)

        return () => window.clearTimeout(timeout)
    }, [searchInput])

    /*
     * Load the selected staff or invitation directory.
     */
    useEffect(() => {
        let active = true

        async function loadDirectory() {
            setLoading(true)
            setError(null)

            try {
                if (view === 'staff') {
                    const response = await getStaff({
                        search: search || undefined,
                        status: staffStatus === 'all'
                            ? undefined
                            : staffStatus,
                        role: staffRole || undefined,
                        page,
                        per_page: 15,
                    })

                    if (active) {
                        setStaffDirectory(response)
                    }
                } else {
                    const response = await getStaffInvitations({
                        search: search || undefined,
                        status: invitationStatus === 'all'
                            ? undefined
                            : invitationStatus,
                        page,
                        per_page: 15,
                    })

                    if (active) {
                        setInvitationDirectory(response)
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
        view,
        search,
        staffStatus,
        staffRole,
        invitationStatus,
        page,
        refreshKey,
    ])

    const staffMembers = staffDirectory?.data ?? []
    const invitations = invitationDirectory?.data ?? []

    function refreshDirectory() {
        setRefreshKey((current) => current + 1)
    }

    function switchView(nextView: StaffView) {
        setView(nextView)
        setPage(1)
        setSearchInput('')
        setSearch('')
        setError(null)
        setSuccess(null)
    }

    async function openEditForm(staffId: number) {
        setError(null)
        setSuccess(null)

        try {
            const response = await getStaffMember(staffId)
            setEditingStaff(response.staff)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        }
    }

    async function handleStatusChange(staff: StaffMember) {
        const nextStatus: StaffStatus = staff.status === 'active'
            ? 'suspended'
            : 'active'

        const confirmed = window.confirm(
            nextStatus === 'suspended'
                ? `Vuoi sospendere ${getStaffName(staff)}? Lo storico e gli appuntamenti esistenti resteranno conservati.`
                : `Vuoi riattivare ${getStaffName(staff)}?`,
        )

        if (!confirmed) {
            return
        }

        setError(null)
        setSuccess(null)

        try {
            const response = await updateStaffStatus(
                staff.id,
                nextStatus,
            )

            setSuccess(response.message)
            refreshDirectory()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        }
    }

    async function handleRevokeInvitation(
        invitation: StaffInvitation,
    ) {
        if (!window.confirm(
            `Vuoi revocare l'invito inviato a ${invitation.email}?`,
        )) {
            return
        }

        setError(null)
        setSuccess(null)

        try {
            const response = await revokeStaffInvitation(
                invitation.id,
            )

            setSuccess(response.message)
            refreshDirectory()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        }
    }

    function handleStaffSaved() {
        setEditingStaff(null)
        setSuccess('Profilo del collaboratore aggiornato correttamente.')
        refreshDirectory()
    }

    function handleInvitationSaved(message: string) {
        setShowInvitationModal(false)
        setView('invitations')
        setInvitationStatus('pending')
        setPage(1)
        setSuccess(message)
        refreshDirectory()
    }

    const pagination = view === 'staff'
        ? staffDirectory
        : invitationDirectory

    const currentPage = pagination?.current_page ?? 1
    const lastPage = pagination?.last_page ?? 1
    const total = pagination?.total ?? 0

    const activeOnPage = staffMembers.filter(
        (staff) => staff.status === 'active',
    ).length

    const professionalsOnPage = staffMembers.filter(
        (staff) => staff.professional_profile !== null,
    ).length

    const pendingOnPage = invitations.filter(
        (invitation) => invitation.status === 'pending',
    ).length

    const acceptedOnPage = invitations.filter(
        (invitation) => invitation.status === 'accepted',
    ).length

    return (
        <section className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">
                        ClinicFlow / Gestione studio
                    </p>

                    <h1 className="mt-2 text-2xl font-bold tracking-tight text-content sm:text-3xl">
                        Personale
                    </h1>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
                        Gestisci collaboratori, professionisti,
                        ruoli e accessi dello studio.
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

                    <Button
                        size="sm"
                        onClick={() => setShowInvitationModal(true)}
                        disabled={roles.length === 0}
                    >
                        <Plus size={16} />
                        Invita collaboratore
                    </Button>
                </div>
            </div>

            {/* Summary cards */}
            {view === 'staff' && staffDirectory && (
                <div className="grid gap-4 sm:grid-cols-3">
                    <article className="glass-panel-violet rounded-2xl p-4">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-content-muted">
                                Totale collaboratori
                            </p>
                            <Users size={19} className="text-fuchsia-200" />
                        </div>

                        <p className="mt-3 text-2xl font-bold text-fuchsia-100">
                            {staffDirectory.total}
                        </p>

                        <p className="mt-1 text-[11px] text-content-subtle">
                            Membri associati allo studio
                        </p>
                    </article>

                    <article className="glass-panel-pink rounded-2xl p-4">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-content-muted">
                                Collaboratori attivi
                            </p>
                            <CheckCircle2 size={19} className="text-pink-200" />
                        </div>

                        <p className="mt-3 text-2xl font-bold text-pink-100">
                            {activeOnPage}
                        </p>

                        <p className="mt-1 text-[11px] text-content-subtle">
                            Nella pagina visualizzata
                        </p>
                    </article>

                    <article className="glass-panel-cyan rounded-2xl p-4">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-content-muted">
                                Profili professionali
                            </p>
                            <Stethoscope size={19} className="text-cyan-200" />
                        </div>

                        <p className="mt-3 text-2xl font-bold text-cyan-100">
                            {professionalsOnPage}
                        </p>

                        <p className="mt-1 text-[11px] text-content-subtle">
                            Nella pagina visualizzata
                        </p>
                    </article>
                </div>
            )}

            {view === 'invitations' && invitationDirectory && (
                <div className="grid gap-4 sm:grid-cols-3">
                    <article className="glass-panel-violet rounded-2xl p-4">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-content-muted">
                                Inviti totali
                            </p>
                            <Mail size={19} className="text-fuchsia-200" />
                        </div>

                        <p className="mt-3 text-2xl font-bold text-fuchsia-100">
                            {invitationDirectory.total}
                        </p>

                        <p className="mt-1 text-[11px] text-content-subtle">
                            Inviti registrati nello studio
                        </p>
                    </article>

                    <article className="glass-panel-pink rounded-2xl p-4">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-content-muted">
                                In attesa
                            </p>
                            <Clock3 size={19} className="text-pink-200" />
                        </div>

                        <p className="mt-3 text-2xl font-bold text-pink-100">
                            {pendingOnPage}
                        </p>

                        <p className="mt-1 text-[11px] text-content-subtle">
                            Nella pagina visualizzata
                        </p>
                    </article>

                    <article className="glass-panel-cyan rounded-2xl p-4">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-content-muted">
                                Accettati
                            </p>
                            <CheckCircle2 size={19} className="text-cyan-200" />
                        </div>

                        <p className="mt-3 text-2xl font-bold text-cyan-100">
                            {acceptedOnPage}
                        </p>

                        <p className="mt-1 text-[11px] text-content-subtle">
                            Nella pagina visualizzata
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

            {/* Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
                <button
                    type="button"
                    onClick={() => switchView('staff')}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                        view === 'staff'
                            ? 'border-violet-200/30 bg-violet-300/15 text-violet-100'
                            : 'border-transparent text-content-muted hover:border-white/10 hover:bg-white/5'
                    }`}
                >
                    <Users size={16} />
                    Collaboratori

                    {staffDirectory && (
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
                            {staffDirectory.total}
                        </span>
                    )}
                </button>

                <button
                    type="button"
                    onClick={() => switchView('invitations')}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                        view === 'invitations'
                            ? 'border-cyan-200/30 bg-cyan-300/15 text-cyan-100'
                            : 'border-transparent text-content-muted hover:border-white/10 hover:bg-white/5'
                    }`}
                >
                    <Mail size={16} />
                    Inviti

                    {invitationDirectory && (
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
                            {invitationDirectory.total}
                        </span>
                    )}
                </button>
            </div>

            {/* Search and filters */}
            <div className="glass-panel rounded-2xl p-4">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <label className="min-w-0 xl:col-span-2">
                        <span className="mb-1.5 block text-xs font-medium text-content-muted">
                            {view === 'staff'
                                ? 'Cerca collaboratore'
                                : 'Cerca invito'}
                        </span>

                        <div className="relative">
                            <Search
                                size={17}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle"
                            />

                            <input
                                type="search"
                                value={searchInput}
                                onChange={(event) =>
                                    setSearchInput(event.target.value)
                                }
                                placeholder={
                                    view === 'staff'
                                        ? 'Nome, cognome o email...'
                                        : 'Nome, cognome o email invitato...'
                                }
                                className={`${inputClass} pl-10`}
                            />
                        </div>
                    </label>

                    {view === 'staff' ? (
                        <>
                            <label>
                                <span className="mb-1.5 block text-xs font-medium text-content-muted">
                                    Stato account
                                </span>

                                <select
                                    className={inputClass}
                                    value={staffStatus}
                                    onChange={(event) => {
                                        setStaffStatus(
                                            event.target.value as
                                                | 'all'
                                                | StaffStatus,
                                        )
                                        setPage(1)
                                    }}
                                >
                                    <option value="all">Tutti</option>
                                    <option value="active">Attivi</option>
                                    <option value="suspended">Sospesi</option>
                                </select>
                            </label>

                            <label>
                                <span className="mb-1.5 block text-xs font-medium text-content-muted">
                                    Ruolo
                                </span>

                                <select
                                    className={inputClass}
                                    value={staffRole}
                                    onChange={(event) => {
                                        setStaffRole(event.target.value)
                                        setPage(1)
                                    }}
                                >
                                    <option value="">Tutti i ruoli</option>

                                    {roles.map((role) => (
                                        <option
                                            key={role.id}
                                            value={role.slug}
                                        >
                                            {role.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </>
                    ) : (
                        <label>
                            <span className="mb-1.5 block text-xs font-medium text-content-muted">
                                Stato invito
                            </span>

                            <select
                                className={inputClass}
                                value={invitationStatus}
                                onChange={(event) => {
                                    setInvitationStatus(
                                        event.target.value as
                                            | 'all'
                                            | StaffInvitationStatus,
                                    )
                                    setPage(1)
                                }}
                            >
                                <option value="all">Tutti</option>
                                <option value="pending">In attesa</option>
                                <option value="accepted">Accettati</option>
                                <option value="expired">Scaduti</option>
                                <option value="revoked">Revocati</option>
                            </select>
                        </label>
                    )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                    <span className="text-[11px] text-content-subtle">
                        {total > 0
                            ? `${total} ${view === 'staff' ? 'collaboratori' : 'inviti'} trovati`
                            : 'Nessun risultato'}
                    </span>

                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearchInput('')
                            setSearch('')
                            setStaffStatus('all')
                            setStaffRole('')
                            setInvitationStatus('all')
                            setPage(1)
                        }}
                    >
                        Azzera filtri
                    </Button>
                </div>
            </div>

            {/* Staff directory */}
            {view === 'staff' && (
                <div className="glass-panel overflow-hidden rounded-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-4 sm:px-5">
                        <div>
                            <h2 className="text-sm font-bold text-content">
                                Elenco collaboratori
                            </h2>

                            <p className="mt-1 text-xs text-content-subtle">
                                Profili, ruoli e stato degli account.
                            </p>
                        </div>

                        {loading && (
                            <span className="flex items-center gap-2 text-[11px] text-cyan-200">
                                <RefreshCw size={13} className="animate-spin" />
                                Aggiornamento
                            </span>
                        )}
                    </div>

                    {loading && !staffDirectory ? (
                        <div className="flex min-h-64 flex-col items-center justify-center">
                            <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />

                            <p className="mt-4 text-sm text-content-muted">
                                Caricamento personale...
                            </p>
                        </div>
                    ) : staffMembers.length === 0 ? (
                        <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
                            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-300/20 bg-violet-400/10 text-violet-200">
                                <Users size={25} />
                            </div>

                            <h3 className="mt-4 text-sm font-bold text-content">
                                Nessun collaboratore trovato
                            </h3>

                            <p className="mt-2 max-w-md text-xs leading-5 text-content-subtle">
                                Non sono presenti collaboratori con i filtri selezionati.
                            </p>

                            <Button
                                size="sm"
                                className="mt-4"
                                onClick={() => setShowInvitationModal(true)}
                            >
                                <Plus size={15} />
                                Invita il primo collaboratore
                            </Button>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[900px] text-left">
                                <thead>
                                    <tr className="border-b border-white/10 bg-white/[0.025]">
                                        <th className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Collaboratore
                                        </th>

                                        <th className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Ruolo
                                        </th>

                                        <th className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Profilo professionale
                                        </th>

                                        <th className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Stato
                                        </th>

                                        <th className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Ingresso
                                        </th>

                                        <th className="px-5 py-3 text-right text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Azioni
                                        </th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {staffMembers.map((staff) => (
                                        <tr
                                            key={staff.id}
                                            className="border-b border-white/5 transition hover:bg-white/[0.025]"
                                        >
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-300/20 bg-violet-400/10 text-violet-200">
                                                        <UserRound size={18} />
                                                    </div>

                                                    <div className="min-w-0">
                                                        <p className="truncate text-sm font-semibold text-content">
                                                            {getStaffName(staff)}
                                                        </p>

                                                        <p className="mt-1 truncate text-xs text-content-muted">
                                                            {staff.email ?? 'Email non disponibile'}
                                                        </p>

                                                        {staff.email_verified_at ? (
                                                            <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-emerald-300">
                                                                <CheckCircle2 size={11} />
                                                                Email verificata
                                                            </span>
                                                        ) : (
                                                            <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-amber-300">
                                                                <Clock3 size={11} />
                                                                Email non verificata
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-5 py-4">
                                                <Badge variant="info">
                                                    {staff.role?.name ?? 'Ruolo non assegnato'}
                                                </Badge>
                                            </td>

                                            <td className="px-5 py-4">
                                                {staff.professional_profile ? (
                                                    <div>
                                                        <p className="text-xs font-medium text-content">
                                                            {staff.professional_profile.specialization
                                                                || 'Professionista'}
                                                        </p>

                                                        {staff.professional_profile.professional_license_number && (
                                                            <p className="mt-1 text-[10px] text-content-subtle">
                                                                Licenza: {staff.professional_profile.professional_license_number}
                                                            </p>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-content-subtle">
                                                        Non previsto
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-5 py-4">
                                                <Badge
                                                    variant={getStaffStatusVariant(staff.status)}
                                                >
                                                    {staff.status === 'active'
                                                        ? 'Attivo'
                                                        : 'Sospeso'}
                                                </Badge>
                                            </td>

                                            <td className="px-5 py-4 text-xs text-content-muted">
                                                {formatDate(staff.joined_at)}
                                            </td>

                                            <td className="px-5 py-4">
                                                <div className="flex justify-end gap-2">
                                                    {staff.role?.slug !== 'owner' && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => void openEditForm(staff.id)}
                                                                title="Modifica collaboratore"
                                                                aria-label={`Modifica ${getStaffName(staff)}`}
                                                                className="rounded-lg border border-white/10 p-2 text-content-muted transition hover:border-violet-300/30 hover:bg-violet-300/10 hover:text-violet-200"
                                                            >
                                                                <Pencil size={15} />
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => void handleStatusChange(staff)}
                                                                title={staff.status === 'active'
                                                                    ? 'Sospendi account'
                                                                    : 'Riattiva account'}
                                                                aria-label={staff.status === 'active'
                                                                    ? `Sospendi ${getStaffName(staff)}`
                                                                    : `Riattiva ${getStaffName(staff)}`}
                                                                className={`rounded-lg border p-2 transition ${
                                                                    staff.status === 'active'
                                                                        ? 'border-rose-300/15 text-rose-200 hover:bg-rose-400/10'
                                                                        : 'border-emerald-300/15 text-emerald-200 hover:bg-emerald-400/10'
                                                                }`}
                                                            >
                                                                {staff.status === 'active'
                                                                    ? <Ban size={15} />
                                                                    : <RotateCcw size={15} />}
                                                            </button>
                                                        </>
                                                    )}

                                                    {staff.role?.slug === 'owner' && (
                                                        <span className="px-2 py-1 text-[10px] text-content-subtle">
                                                            Proprietario
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* Invitations directory */}
            {view === 'invitations' && (
                <div className="glass-panel overflow-hidden rounded-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-4 sm:px-5">
                        <div>
                            <h2 className="text-sm font-bold text-content">
                                Inviti inviati
                            </h2>

                            <p className="mt-1 text-xs text-content-subtle">
                                Stato degli inviti e relative scadenze.
                            </p>
                        </div>

                        {loading && (
                            <span className="flex items-center gap-2 text-[11px] text-cyan-200">
                                <RefreshCw size={13} className="animate-spin" />
                                Aggiornamento
                            </span>
                        )}
                    </div>

                    {loading && !invitationDirectory ? (
                        <div className="flex min-h-64 flex-col items-center justify-center">
                            <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />

                            <p className="mt-4 text-sm text-content-muted">
                                Caricamento inviti...
                            </p>
                        </div>
                    ) : invitations.length === 0 ? (
                        <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
                            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-300/20 bg-cyan-400/10 text-cyan-200">
                                <Mail size={25} />
                            </div>

                            <h3 className="mt-4 text-sm font-bold text-content">
                                Nessun invito trovato
                            </h3>

                            <p className="mt-2 max-w-md text-xs leading-5 text-content-subtle">
                                Non ci sono inviti con i filtri selezionati.
                            </p>

                            <Button
                                size="sm"
                                className="mt-4"
                                onClick={() => setShowInvitationModal(true)}
                            >
                                <Send size={15} />
                                Invia un invito
                            </Button>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[850px] text-left">
                                <thead>
                                    <tr className="border-b border-white/10 bg-white/[0.025]">
                                        <th className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Invitato
                                        </th>

                                        <th className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Ruolo
                                        </th>

                                        <th className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Stato
                                        </th>

                                        <th className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Scadenza
                                        </th>

                                        <th className="px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Creato da
                                        </th>

                                        <th className="px-5 py-3 text-right text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                            Azioni
                                        </th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {invitations.map((invitation) => (
                                        <tr
                                            key={invitation.id}
                                            className="border-b border-white/5 transition hover:bg-white/[0.025]"
                                        >
                                            <td className="px-5 py-4">
                                                <p className="text-sm font-semibold text-content">
                                                    {invitation.first_name} {invitation.last_name}
                                                </p>

                                                <p className="mt-1 text-xs text-content-muted">
                                                    {invitation.email}
                                                </p>
                                            </td>

                                            <td className="px-5 py-4">
                                                <Badge variant="info">
                                                    {invitation.role?.name ?? '—'}
                                                </Badge>
                                            </td>

                                            <td className="px-5 py-4">
                                                <Badge
                                                    variant={getInvitationStatusVariant(invitation.status)}
                                                >
                                                    {getInvitationStatusLabel(invitation.status)}
                                                </Badge>
                                            </td>

                                            <td className="px-5 py-4 text-xs text-content-muted">
                                                {formatDate(invitation.expires_at)}
                                            </td>

                                            <td className="px-5 py-4 text-xs text-content-muted">
                                                {invitation.creator?.name ?? '—'}
                                            </td>

                                            <td className="px-5 py-4 text-right">
                                                {invitation.status === 'pending' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleRevokeInvitation(invitation)}
                                                        title="Revoca invito"
                                                        aria-label={`Revoca invito per ${invitation.email}`}
                                                        className="rounded-lg border border-rose-300/15 p-2 text-rose-200 transition hover:bg-rose-400/10"
                                                    >
                                                        <XCircle size={16} />
                                                    </button>
                                                )}

                                                {invitation.status !== 'pending' && (
                                                    <span className="text-[10px] text-content-subtle">
                                                        Nessuna azione
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* Pagination */}
            {pagination && lastPage > 1 && (
                <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.025] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-content-muted">
                        Pagina {currentPage} di {lastPage}
                        {' · '}
                        {pagination.from ?? 0}–{pagination.to ?? 0}
                        {' di '}
                        {total}
                    </p>

                    <div className="flex items-center gap-2">
                        <Button
                            variant="secondary"
                            size="sm"
                            disabled={currentPage <= 1 || loading}
                            onClick={() => setPage((current) =>
                                Math.max(1, current - 1),
                            )}
                        >
                            <ChevronLeft size={15} />
                            Precedente
                        </Button>

                        <Button
                            variant="secondary"
                            size="sm"
                            disabled={currentPage >= lastPage || loading}
                            onClick={() => setPage((current) =>
                                Math.min(lastPage, current + 1),
                            )}
                        >
                            Successiva
                            <ChevronRight size={15} />
                        </Button>
                    </div>
                </div>
            )}

            {/* Modals */}
            {editingStaff && (
                <StaffFormModal
                    staff={editingStaff}
                    roles={roles}
                    onClose={() => setEditingStaff(null)}
                    onSaved={handleStaffSaved}
                />
            )}

            {showInvitationModal && (
                <StaffInvitationModal
                    roles={roles}
                    onClose={() => setShowInvitationModal(false)}
                    onSaved={handleInvitationSaved}
                />
            )}
        </section>
    )
}