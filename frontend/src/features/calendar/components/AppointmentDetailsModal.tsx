import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import {
    CalendarDays,
    UserRound,
    Stethoscope,
    DoorOpen,
    Pencil,
    X,
    Check,
    Ban,
    CircleCheck,
    Play,
    UserCheck,
    AlertCircle,
    HardDrive,
} from 'lucide-react'

import type {
    CalendarAppointment,
    AppointmentStatus,
    CalendarEquipmentStatus,
} from '../types/calendar'

import type { Equipment } from '../../resources/types/resources'

import {
    updateAppointment,
    updateAppointmentStatus,
    cancelAppointment,
} from '../services/calendarServices'

import { getEquipments } from '../../resources/services/resourceService'

interface AppointmentDetailsModalProps {
    appointment: CalendarAppointment
    timezone: string
    onClose: () => void
    onSaved: () => void
}

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

interface EquipmentOption {
    id: number
    code: string
    name: string
    status: CalendarEquipmentStatus
    room_id: number | null
    category?: string | null
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

const statusLabels: Record<AppointmentStatus, string> = {
    scheduled: 'Programmato',
    confirmed: 'Confermato',
    checked_in: 'In attesa',
    in_progress: 'In corso',
    completed: 'Completato',
    cancelled: 'Cancellato',
    no_show: 'Non presentato',
}

const statusStyles: Record<AppointmentStatus, string> = {
    scheduled: 'bg-blue-400/15 text-blue-200',
    confirmed: 'bg-cyan-400/15 text-cyan-200',
    checked_in: 'bg-amber-400/15 text-amber-200',
    in_progress: 'bg-violet-400/15 text-violet-200',
    completed: 'bg-emerald-400/15 text-emerald-200',
    cancelled: 'bg-rose-400/15 text-rose-200',
    no_show: 'bg-orange-400/15 text-orange-200',
}

const equipmentStatusLabels: Record<
    CalendarEquipmentStatus,
    string
> = {
    operational: 'Operativa',
    maintenance: 'In manutenzione',
    out_of_service: 'Fuori servizio',
    retired: 'Ritirata',
}

const equipmentStatusStyles: Record<
    CalendarEquipmentStatus,
    string
> = {
    operational: 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200',
    maintenance: 'border-amber-300/20 bg-amber-400/10 text-amber-200',
    out_of_service: 'border-rose-300/20 bg-rose-400/10 text-rose-200',
    retired: 'border-slate-300/20 bg-slate-400/10 text-slate-300',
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

/**
 * Converts an ISO date into a date/time suitable for input controls,
 * using the studio timezone rather than the browser timezone.
 */
function getLocalDateTime(
    value: string | null,
    timezone: string,
): { date: string; time: string } {
    if (!value) {
        return { date: '', time: '' }
    }

    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(new Date(value))

    const getPart = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find((part) => part.type === type)?.value ?? ''

    return {
        date: `${getPart('year')}-${getPart('month')}-${getPart('day')}`,
        time: `${getPart('hour')}:${getPart('minute')}`,
    }
}

function getAllowedNextStatuses(
    status: AppointmentStatus,
): AppointmentStatus[] {
    const transitions: Record<
        AppointmentStatus,
        AppointmentStatus[]
    > = {
        scheduled: ['confirmed', 'no_show'],
        confirmed: ['checked_in', 'no_show'],
        checked_in: ['in_progress', 'no_show'],
        in_progress: ['completed'],
        completed: [],
        cancelled: [],
        no_show: [],
    }

    return transitions[status]
}

const statusActions: Record<
    AppointmentStatus,
    { label: string; icon: typeof Check }
> = {
    scheduled: {
        label: 'Conferma appuntamento',
        icon: Check,
    },
    confirmed: {
        label: 'Registra arrivo paziente',
        icon: UserCheck,
    },
    checked_in: {
        label: 'Inizia trattamento',
        icon: Play,
    },
    in_progress: {
        label: 'Completa appuntamento',
        icon: CircleCheck,
    },
    completed: {
        label: 'Completato',
        icon: CircleCheck,
    },
    cancelled: {
        label: 'Cancellato',
        icon: Ban,
    },
    no_show: {
        label: 'Non presentato',
        icon: AlertCircle,
    },
}

export function AppointmentDetailsModal({
    appointment,
    timezone,
    onClose,
    onSaved,
}: AppointmentDetailsModalProps) {
    const initialStart = getLocalDateTime(
        appointment.start_at,
        timezone,
    )

    const initialEnd = getLocalDateTime(
        appointment.end_at,
        timezone,
    )

    const [date, setDate] = useState(initialStart.date)
    const [startTime, setStartTime] = useState(initialStart.time)
    const [endTime, setEndTime] = useState(initialEnd.time)
    const [title, setTitle] = useState(appointment.title ?? '')

    const [cancellationReason, setCancellationReason] = useState('')
    const [showCancellation, setShowCancellation] = useState(false)

    const [equipmentCatalog, setEquipmentCatalog] = useState<Equipment[]>([])
    const [equipmentLoading, setEquipmentLoading] = useState(true)
    const [equipmentLoadError, setEquipmentLoadError] =
        useState<string | null>(null)

    const [selectedEquipmentIds, setSelectedEquipmentIds] = useState<number[]>(
        () => (appointment.equipments ?? []).map((equipment) => equipment.id),
    )

    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const canEdit = [
        'scheduled',
        'confirmed',
    ].includes(appointment.status)

    const canCancel = [
        'scheduled',
        'confirmed',
        'checked_in',
    ].includes(appointment.status)

    const nextStatuses = getAllowedNextStatuses(
        appointment.status,
    )

    const isTerminal = [
        'completed',
        'cancelled',
        'no_show',
    ].includes(appointment.status)

    /*
     * Load the equipment catalog.
     * All pages are retrieved so the user can see every compatible resource.
     */
    useEffect(() => {
        let active = true

        async function loadEquipmentCatalog() {
            setEquipmentLoading(true)
            setEquipmentLoadError(null)

            try {
                const firstPage = await getEquipments({
                    status: 'all',
                    per_page: 100,
                    page: 1,
                })

                const allEquipments = [...firstPage.data]

                for (
                    let currentPage = 2;
                    currentPage <= firstPage.last_page;
                    currentPage += 1
                ) {
                    if (!active) {
                        return
                    }

                    const response = await getEquipments({
                        status: 'all',
                        per_page: 100,
                        page: currentPage,
                    })

                    allEquipments.push(...response.data)
                }

                if (active) {
                    setEquipmentCatalog(allEquipments)
                }
            } catch (requestError: unknown) {
                if (active) {
                    setEquipmentLoadError(
                        getErrorMessage(requestError),
                    )
                }
            } finally {
                if (active) {
                    setEquipmentLoading(false)
                }
            }
        }

        void loadEquipmentCatalog()

        return () => {
            active = false
        }
    }, [])

    /*
     * Equipment already assigned to this appointment is always displayed.
     * New resources must be operational and compatible with the appointment room.
     */
    const assignedEquipments = appointment.equipments ?? []
    const appointmentRoomId = appointment.room?.id ?? null

    const compatibleCatalogEquipments = equipmentCatalog.filter(
        (equipment) => {
            if (equipment.status !== 'operational') {
                return false
            }

            return (
                equipment.room_id === null
                || (
                    appointmentRoomId !== null
                    && equipment.room_id === appointmentRoomId
                )
            )
        },
    )

    /*
     * Merge compatible catalog equipment with existing assignments.
     * This keeps unavailable historical assignments visible.
     */
    const equipmentOptions: EquipmentOption[] = (() => {
        const options = new Map<number, EquipmentOption>()

        compatibleCatalogEquipments.forEach((equipment) => {
            options.set(equipment.id, {
                id: equipment.id,
                code: equipment.code,
                name: equipment.name,
                status: equipment.status,
                room_id: equipment.room_id,
                category: equipment.category,
            })
        })

        assignedEquipments.forEach((equipment) => {
            if (!options.has(equipment.id)) {
                options.set(equipment.id, {
                    id: equipment.id,
                    code: equipment.code,
                    name: equipment.name,
                    status: equipment.status,
                    room_id: equipment.room_id,
                })
            }
        })

        return Array.from(options.values()).sort(
            (first, second) => first.name.localeCompare(second.name, 'it'),
        )
    })()

    function canUseEquipment(equipment: EquipmentOption): boolean {
        if (equipment.status !== 'operational') {
            return false
        }

        return (
            equipment.room_id === null
            || (
                appointmentRoomId !== null
                && equipment.room_id === appointmentRoomId
            )
        )
    }

    function getEquipmentUnavailableReason(
        equipment: EquipmentOption,
    ): string {
        if (equipment.status !== 'operational') {
            return equipmentStatusLabels[equipment.status]
        }

        if (
            equipment.room_id !== null
            && equipment.room_id !== appointmentRoomId
        ) {
            return 'Assegnata a un’altra sala'
        }

        return 'Non disponibile'
    }

    function toggleEquipment(equipment: EquipmentOption) {
        const isSelected = selectedEquipmentIds.includes(equipment.id)

        if (isSelected) {
            setSelectedEquipmentIds((currentIds) =>
                currentIds.filter((id) => id !== equipment.id),
            )
            return
        }

        if (!canUseEquipment(equipment)) {
            return
        }

        setSelectedEquipmentIds((currentIds) => [
            ...currentIds,
            equipment.id,
        ])
    }

    const selectedUnavailableEquipments = selectedEquipmentIds
        .map((id) =>
            equipmentOptions.find((equipment) => equipment.id === id),
        )
        .filter(
            (equipment): equipment is EquipmentOption =>
                equipment !== undefined && !canUseEquipment(equipment),
        )

    async function handleSave() {
        setError(null)

        if (!date || !startTime || !endTime) {
            setError('Completa data e orario.')
            return
        }

        if (endTime <= startTime) {
            setError(
                'L’orario di fine deve essere successivo all’inizio.',
            )
            return
        }

        if (selectedUnavailableEquipments.length > 0) {
            setError(
                'Una o più attrezzature assegnate non sono più utilizzabili. Rimuovile oppure sostituiscile prima di salvare.',
            )
            return
        }

        setSubmitting(true)

        try {
            await updateAppointment(appointment.id, {
                start_at: `${date} ${startTime}:00`,
                end_at: `${date} ${endTime}:00`,
                title: title.trim() || null,
                equipment_ids: selectedEquipmentIds,
            })

            onSaved()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSubmitting(false)
        }
    }

    async function handleStatusChange(
        status: AppointmentStatus,
    ) {
        setError(null)
        setSubmitting(true)

        try {
            await updateAppointmentStatus(
                appointment.id,
                status,
            )

            onSaved()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSubmitting(false)
        }
    }

    async function handleCancellation() {
        setError(null)
        setSubmitting(true)

        try {
            await cancelAppointment(
                appointment.id,
                cancellationReason.trim() || undefined,
            )

            onSaved()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSubmitting(false)
        }
    }

    const formattedDate = appointment.start_at
        ? new Intl.DateTimeFormat('it-IT', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: timezone,
        }).format(new Date(appointment.start_at))
        : 'Data non disponibile'

    return (
        <div
            className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-3 backdrop-blur-md sm:p-6"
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

                {/* Header */}
                <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-violet-400/15 via-transparent to-cyan-400/10 px-5 py-5 sm:px-7">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-300/25 bg-violet-400/15 text-violet-200">
                            <CalendarDays size={21} />
                        </div>

                        <div className="min-w-0">
                            <h2 className="truncate text-lg font-bold text-content">
                                Dettaglio appuntamento
                            </h2>

                            <p className="mt-1 text-xs capitalize text-content-subtle">
                                {formattedDate}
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

                <div className="max-h-[70vh] space-y-6 overflow-y-auto p-5 sm:p-7">

                    {/* Status */}
                    <section className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-content-subtle">
                                Stato appuntamento
                            </p>

                            <span
                                className={`
                                    mt-2 inline-flex rounded-full px-3 py-1.5
                                    text-xs font-semibold
                                    ${statusStyles[appointment.status]}
                                `}
                            >
                                {statusLabels[appointment.status]}
                            </span>
                        </div>

                        <div className="text-right">
                            <p className="text-xs text-content-subtle">
                                ID appuntamento
                            </p>

                            <p className="mt-1 text-sm font-bold tabular-nums text-content">
                                #{appointment.id}
                            </p>
                        </div>
                    </section>

                    {/* Patient / dentist / room */}
                    <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-white/10 bg-white/[0.045] p-3">
                            <div className="flex items-center gap-2 text-violet-200">
                                <UserRound size={15} />

                                <span className="text-[10px] font-semibold uppercase tracking-wide">
                                    Paziente
                                </span>
                            </div>

                            <p className="mt-2 truncate text-sm font-semibold text-content">
                                {appointment.patient.name || 'Non disponibile'}
                            </p>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-white/[0.045] p-3">
                            <div className="flex items-center gap-2 text-cyan-200">
                                <Stethoscope size={15} />

                                <span className="text-[10px] font-semibold uppercase tracking-wide">
                                    Professionista
                                </span>
                            </div>

                            <p className="mt-2 truncate text-sm font-semibold text-content">
                                {appointment.dentist.name || 'Non assegnato'}
                            </p>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-white/[0.045] p-3">
                            <div className="flex items-center gap-2 text-pink-200">
                                <DoorOpen size={15} />

                                <span className="text-[10px] font-semibold uppercase tracking-wide">
                                    Sala
                                </span>
                            </div>

                            <p className="mt-2 truncate text-sm font-semibold text-content">
                                {appointment.room?.name || 'Non assegnata'}
                            </p>
                        </div>
                    </section>

                    {/* Treatments */}
                    {appointment.treatments.length > 0 && (
                        <section>
                            <h3 className="mb-3 text-sm font-semibold text-content">
                                Trattamenti associati
                            </h3>

                            <div className="space-y-2">
                                {appointment.treatments.map((treatment, index) => (
                                    <div
                                        key={`${treatment.id}-${index}`}
                                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-3"
                                    >
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium text-content">
                                                {treatment.name || 'Trattamento'}
                                            </p>

                                            <p className="mt-1 text-xs text-content-subtle">
                                                {treatment.duration_minutes} min
                                                {' · '}
                                                Quantità: {treatment.quantity}
                                            </p>
                                        </div>

                                        <p className="shrink-0 text-sm font-semibold tabular-nums text-cyan-100">
                                            {(treatment.price * treatment.quantity).toFixed(2)} €
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Equipment assignments */}
                    <section className="space-y-3 border-t border-white/10 pt-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <HardDrive
                                    size={16}
                                    className="text-cyan-200"
                                />

                                <h3 className="text-sm font-semibold text-content">
                                    Attrezzature assegnate
                                </h3>
                            </div>

                            <span className="rounded-full border border-cyan-300/15 bg-cyan-400/10 px-2.5 py-1 text-[10px] font-semibold text-cyan-200">
                                {selectedEquipmentIds.length} selezionate
                            </span>
                        </div>

                        {canEdit && (
                            <p className="text-xs leading-5 text-content-muted">
                                Puoi aggiungere o rimuovere le attrezzature
                                associate all'appuntamento. Sono selezionabili
                                soltanto quelle operative e compatibili con la sala.
                            </p>
                        )}

                        {equipmentLoading && (
                            <p className="rounded-xl border border-white/10 bg-white/[0.035] p-3 text-xs text-content-subtle">
                                Caricamento catalogo attrezzature...
                            </p>
                        )}

                        {equipmentLoadError && (
                            <div className="rounded-xl border border-amber-300/20 bg-amber-400/[0.07] p-3">
                                <p className="text-xs leading-5 text-amber-100/90">
                                    Non è stato possibile caricare il catalogo completo.
                                    Le attrezzature già assegnate restano visibili.
                                    {canEdit
                                        ? ' Puoi rimuovere le assegnazioni esistenti, ma non aggiungere nuove risorse.'
                                        : ''}
                                </p>
                            </div>
                        )}

                        {equipmentOptions.length === 0 ? (
                            <div className="rounded-xl border border-white/10 bg-white/[0.035] p-4">
                                <p className="text-xs text-content-subtle">
                                    Nessuna attrezzatura associata a questo appuntamento.
                                </p>
                            </div>
                        ) : (
                            <div className="max-h-60 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.025] p-3">
                                {equipmentOptions.map((equipment) => {
                                    const isSelected =
                                        selectedEquipmentIds.includes(equipment.id)

                                    const isUsable =
                                        canUseEquipment(equipment)

                                    return (
                                        <label
                                            key={equipment.id}
                                            className={`
                                                flex items-center gap-3 rounded-xl
                                                border p-3 transition
                                                ${isSelected
                                                    ? 'border-cyan-300/25 bg-cyan-400/[0.06]'
                                                    : 'border-white/[0.06] bg-white/[0.025]'
                                                }
                                                ${canEdit && isUsable
                                                    ? 'cursor-pointer hover:bg-white/[0.055]'
                                                    : ''
                                                }
                                            `}
                                        >
                                            {canEdit ? (
                                                <input
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() => toggleEquipment(equipment)}
                                                    disabled={
                                                        submitting
                                                        || (!isSelected && !isUsable)
                                                    }
                                                    className="h-4 w-4 shrink-0 accent-cyan-400"
                                                />
                                            ) : (
                                                <div className="flex h-4 w-4 shrink-0 items-center justify-center">
                                                    {isSelected && (
                                                        <Check
                                                            size={15}
                                                            className="text-cyan-200"
                                                        />
                                                    )}
                                                </div>
                                            )}

                                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-300/15 bg-cyan-400/10 text-cyan-200">
                                                <HardDrive size={16} />
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-xs font-semibold text-content">
                                                    {equipment.name}
                                                </p>

                                                <p className="mt-1 truncate text-[10px] text-content-subtle">
                                                    {equipment.code}
                                                    {equipment.category
                                                        ? ` · ${equipment.category}`
                                                        : ''}
                                                </p>
                                            </div>

                                            <span
                                                className={`
                                                    shrink-0 rounded-full border px-2 py-1
                                                    text-[9px] font-semibold
                                                    ${equipmentStatusStyles[equipment.status]}
                                                `}
                                            >
                                                {equipmentStatusLabels[equipment.status]}
                                            </span>

                                            {canEdit && !isUsable && !isSelected && (
                                                <span className="hidden text-[9px] text-content-subtle sm:inline">
                                                    {getEquipmentUnavailableReason(equipment)}
                                                </span>
                                            )}
                                        </label>
                                    )
                                })}
                            </div>
                        )}

                        {canEdit && selectedUnavailableEquipments.length > 0 && (
                            <div className="flex items-start gap-2 rounded-xl border border-amber-300/20 bg-amber-400/[0.07] p-3">
                                <AlertCircle
                                    size={16}
                                    className="mt-0.5 shrink-0 text-amber-200"
                                />

                                <p className="text-xs leading-5 text-amber-100/90">
                                    Alcune attrezzature assegnate non sono più operative
                                    o compatibili con la sala. Deselezionale oppure
                                    sostituiscile prima di salvare le modifiche.
                                </p>
                            </div>
                        )}
                    </section>

                    {/* Editable fields */}
                    <section className="space-y-4 border-t border-white/10 pt-5">
                        <div className="flex items-center gap-2">
                            <Pencil
                                size={16}
                                className="text-violet-300"
                            />

                            <h3 className="text-sm font-semibold text-content">
                                Dati organizzativi
                            </h3>
                        </div>

                        <label className="block">
                            <span className="mb-2 block text-xs font-semibold text-content-muted">
                                Titolo appuntamento
                            </span>

                            <input
                                type="text"
                                value={title}
                                onChange={(event) =>
                                    setTitle(event.target.value)
                                }
                                disabled={!canEdit || submitting}
                                maxLength={150}
                                className={inputClass}
                            />
                        </label>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <label>
                                <span className="mb-2 block text-xs font-semibold text-content-muted">
                                    Data
                                </span>

                                <input
                                    type="date"
                                    value={date}
                                    onChange={(event) =>
                                        setDate(event.target.value)
                                    }
                                    disabled={!canEdit || submitting}
                                    className={inputClass}
                                />
                            </label>

                            <label>
                                <span className="mb-2 block text-xs font-semibold text-content-muted">
                                    Inizio
                                </span>

                                <input
                                    type="time"
                                    value={startTime}
                                    onChange={(event) =>
                                        setStartTime(event.target.value)
                                    }
                                    disabled={!canEdit || submitting}
                                    className={inputClass}
                                />
                            </label>

                            <label>
                                <span className="mb-2 block text-xs font-semibold text-content-muted">
                                    Fine
                                </span>

                                <input
                                    type="time"
                                    value={endTime}
                                    onChange={(event) =>
                                        setEndTime(event.target.value)
                                    }
                                    disabled={!canEdit || submitting}
                                    className={inputClass}
                                />
                            </label>
                        </div>

                        <p className="text-[11px] text-content-subtle">
                            Gli orari sono espressi nel fuso dello studio: {timezone}.
                        </p>

                        {!canEdit && (
                            <p className="text-xs text-amber-200/80">
                                Questo appuntamento non è più modificabile.
                            </p>
                        )}

                        {canEdit && (
                            <button
                                type="button"
                                onClick={handleSave}
                                disabled={
                                    submitting
                                    || selectedUnavailableEquipments.length > 0
                                }
                                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-950/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <Check size={15} />

                                {submitting
                                    ? 'Salvataggio...'
                                    : 'Salva modifiche'}
                            </button>
                        )}
                    </section>

                    {/* Status actions */}
                    {nextStatuses.length > 0 && (
                        <section className="space-y-3 border-t border-white/10 pt-5">
                            <h3 className="text-sm font-semibold text-content">
                                Gestione appuntamento
                            </h3>

                            {nextStatuses.map((status) => {
                                const action = statusActions[status]
                                const ActionIcon = action.icon

                                return (
                                    <button
                                        key={status}
                                        type="button"
                                        onClick={() => handleStatusChange(status)}
                                        disabled={submitting}
                                        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.055] px-4 py-2.5 text-xs font-semibold text-content transition hover:border-violet-300/30 hover:bg-violet-400/10 disabled:opacity-50"
                                    >
                                        <ActionIcon size={16} />

                                        {status === 'no_show'
                                            ? 'Segna come non presentato'
                                            : action.label}
                                    </button>
                                )
                            })}
                        </section>
                    )}

                    {/* Cancellation */}
                    {canCancel && (
                        <section className="space-y-3 border-t border-white/10 pt-5">
                            {!showCancellation ? (
                                <button
                                    type="button"
                                    onClick={() => setShowCancellation(true)}
                                    disabled={submitting}
                                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-300/20 bg-rose-400/10 px-4 py-2.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-400/15 disabled:opacity-50"
                                >
                                    <Ban size={16} />

                                    Cancella appuntamento
                                </button>
                            ) : (
                                <div className="space-y-3 rounded-xl border border-rose-300/20 bg-rose-400/[0.06] p-4">
                                    <h3 className="text-sm font-semibold text-rose-100">
                                        Conferma cancellazione
                                    </h3>

                                    <p className="text-xs leading-5 text-content-muted">
                                        L’appuntamento verrà contrassegnato come cancellato.
                                        Il suo storico resterà conservato.
                                    </p>

                                    <label className="block">
                                        <span className="mb-2 block text-xs font-semibold text-content-muted">
                                            Motivazione (facoltativa)
                                        </span>

                                        <textarea
                                            value={cancellationReason}
                                            onChange={(event) =>
                                                setCancellationReason(event.target.value)
                                            }
                                            maxLength={1000}
                                            rows={3}
                                            placeholder="Inserisci la motivazione..."
                                            className={`${inputClass} resize-y`}
                                            disabled={submitting}
                                        />
                                    </label>

                                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                        <button
                                            type="button"
                                            onClick={() => setShowCancellation(false)}
                                            disabled={submitting}
                                            className="min-h-10 rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-content-muted hover:bg-white/5"
                                        >
                                            Indietro
                                        </button>

                                        <button
                                            type="button"
                                            onClick={handleCancellation}
                                            disabled={submitting}
                                            className="min-h-10 rounded-xl bg-rose-500/80 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
                                        >
                                            {submitting
                                                ? 'Cancellazione...'
                                                : 'Conferma cancellazione'}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </section>
                    )}

                    {isTerminal && (
                        <p className="rounded-xl border border-white/10 bg-white/[0.035] p-3 text-xs leading-5 text-content-subtle">
                            Questo appuntamento si trova in uno stato conclusivo.
                            Non sono disponibili ulteriori modifiche operative.
                        </p>
                    )}

                    {/* Error */}
                    {error && (
                        <div className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-3">
                            <p className="text-sm leading-6 text-rose-200">
                                {error}
                            </p>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex justify-end border-t border-white/10 bg-white/[0.025] p-5 sm:px-7">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        className="min-h-10 rounded-xl border border-white/10 px-5 py-2 text-xs font-semibold text-content-muted transition hover:bg-white/10 hover:text-content disabled:opacity-50"
                    >
                        Chiudi
                    </button>
                </div>
            </div>
        </div>
    )
}