import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { isAxiosError } from 'axios'
import {
    AlertCircle,
    CalendarDays,
    CalendarOff,
    Check,
    Clock3,
    DoorClosed,
    Plus,
    RefreshCw,
    Trash2,
    UserRound,
    Wrench,
    X,
} from 'lucide-react'

import { Button } from '../../../components/ui/button'

import {
    getSchedule,
    createBusinessHour,
    updateBusinessHour,
    deactivateBusinessHour,
    createAvailability,
    updateAvailability,
    deactivateAvailability,
    requestTimeOff,
    reviewTimeOff,
    createClosure,
    updateClosure,
    deactivateClosure,
    createRoomBlock,
    updateRoomBlock,
    cancelRoomBlock,
} from '../services/scheduleServices'

import {
    addDays,
    getDateKey,
} from '../utils/calendarDate'

import type {
    CalendarDentist,
    CalendarRoom,
} from '../types/calendar'

import type {
    ScheduleResponse,
    StudioBusinessHour,
    ProfessionalAvailability,
    ProfessionalTimeOff,
    StudioClosure,
    RoomBlock,
    BusinessHourPayload,
    AvailabilityPayload,
    TimeOffPayload,
    ClosurePayload,
    RoomBlockPayload,
    RoomBlockUpdatePayload,
    StudioClosureType,
    TimeOffType,
    RoomBlockType,
} from '../types/schedule'

interface ScheduleManagementPanelProps {
    timezone: string
}

type SectionKey =
    | 'hours'
    | 'availability'
    | 'time-off'
    | 'closures'
    | 'rooms'

interface ApiErrorResponse {
    message?: string
    errors?: Record<string, string[]>
}

const controlClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

const weekDays = [
    { value: 1, label: 'Lunedì' },
    { value: 2, label: 'Martedì' },
    { value: 3, label: 'Mercoledì' },
    { value: 4, label: 'Giovedì' },
    { value: 5, label: 'Venerdì' },
    { value: 6, label: 'Sabato' },
    { value: 0, label: 'Domenica' },
]

const closureTypes: { value: StudioClosureType; label: string }[] = [
    { value: 'public_holiday', label: 'Festività pubblica' },
    { value: 'holiday', label: 'Ferie dello studio' },
    { value: 'special_closure', label: 'Chiusura straordinaria' },
    { value: 'other', label: 'Altro' },
]

const timeOffTypes: { value: TimeOffType; label: string }[] = [
    { value: 'vacation', label: 'Ferie' },
    { value: 'sick_leave', label: 'Malattia' },
    { value: 'personal', label: 'Permesso personale' },
    { value: 'training', label: 'Formazione' },
    { value: 'other', label: 'Altro' },
]

const roomBlockTypes: { value: RoomBlockType; label: string }[] = [
    { value: 'maintenance', label: 'Manutenzione' },
    { value: 'repair', label: 'Riparazione' },
    { value: 'cleaning', label: 'Pulizia' },
    { value: 'other', label: 'Altro' },
]

const tabs: {
    key: SectionKey
    label: string
    icon: typeof Clock3
}[] = [
        { key: 'hours', label: 'Orari studio', icon: Clock3 },
        { key: 'availability', label: 'Professionisti', icon: UserRound },
        { key: 'time-off', label: 'Assenze', icon: CalendarOff },
        { key: 'closures', label: 'Chiusure', icon: CalendarDays },
        { key: 'rooms', label: 'Sale', icon: Wrench },
    ]

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiErrorResponse>(error)) {
        const validationMessages = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()

        return (
            validationMessages[0]
            ?? error.response?.data?.message
            ?? 'Non è stato possibile completare l’operazione.'
        )
    }

    return 'Si è verificato un errore imprevisto.'
}

function getWeekDayLabel(day: number): string {
    return weekDays.find((item) => item.value === day)?.label
        ?? 'Giorno non valido'
}

function formatDateTime(value: string, timezone: string): string {
    return new Intl.DateTimeFormat('it-IT', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: timezone,
    }).format(new Date(value))
}

function toApiDateTime(value: string): string {
    return value.replace('T', ' ')
}

function toLocalDateTimeInput(
    value: string,
    timezone: string,
): string {
    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return ''
    }

    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(date)

    const values = Object.fromEntries(
        parts.map((part) => [part.type, part.value]),
    )

    return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}

function Field({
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

function SectionHeading({
    title,
    description,
    action,
}: {
    title: string
    description: string
    action?: ReactNode
}) {
    return (
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <h3 className="text-base font-bold text-content">
                    {title}
                </h3>
                <p className="mt-1 text-xs leading-5 text-content-subtle">
                    {description}
                </p>
            </div>

            {action}
        </div>
    )
}

function EmptyState({ message }: { message: string }) {
    return (
        <div className="rounded-xl border border-dashed border-outline px-4 py-8 text-center">
            <CalendarDays
                size={22}
                className="mx-auto text-content-subtle"
            />
            <p className="mt-3 text-sm text-content-muted">
                {message}
            </p>
        </div>
    )
}

/* =========================================================
 * BUSINESS HOURS
 * ======================================================= */

interface BusinessHoursSectionProps {
    items: StudioBusinessHour[]
    busy: boolean
    onSave: (
        id: number | null,
        payload: BusinessHourPayload,
    ) => Promise<boolean>
    onDeactivate: (id: number) => Promise<boolean>
}

function BusinessHoursSection({
    items,
    busy,
    onSave,
    onDeactivate,
}: BusinessHoursSectionProps) {
    const emptyDraft = {
        day_of_week: '1',
        start_time: '09:00',
        end_time: '18:00',
        effective_from: '',
        effective_until: '',
    }

    const [showForm, setShowForm] = useState(false)
    const [editingId, setEditingId] = useState<number | null>(null)
    const [draft, setDraft] = useState(emptyDraft)

    function startCreate() {
        setEditingId(null)
        setDraft(emptyDraft)
        setShowForm(true)
    }

    function startEdit(item: StudioBusinessHour) {
        setEditingId(item.id)
        setDraft({
            day_of_week: String(item.day_of_week),
            start_time: item.start_time.slice(0, 5),
            end_time: item.end_time.slice(0, 5),
            effective_from: item.effective_from ?? '',
            effective_until: item.effective_until ?? '',
        })
        setShowForm(true)
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        const payload: BusinessHourPayload = {
            day_of_week: Number(draft.day_of_week),
            start_time: draft.start_time,
            end_time: draft.end_time,
            effective_from: draft.effective_from || null,
            effective_until: draft.effective_until || null,
        }

        const saved = await onSave(editingId, payload)

        if (saved) {
            setShowForm(false)
            setEditingId(null)
            setDraft(emptyDraft)
        }
    }

    async function handleDeactivate(id: number) {
        if (!window.confirm(
            'Vuoi disattivare questo orario di apertura?',
        )) {
            return
        }

        await onDeactivate(id)
    }

    return (
        <div>
            <SectionHeading
                title="Orari di apertura dello studio"
                description="Definisci le fasce settimanali in cui lo studio è operativo."
                action={
                    <Button
                        size="sm"
                        onClick={startCreate}
                        disabled={busy}
                    >
                        <Plus size={15} />
                        Nuovo orario
                    </Button>
                }
            />

            {showForm && (
                <form
                    onSubmit={handleSubmit}
                    className="mb-5 rounded-2xl border border-violet-300/20 bg-violet-300/[0.045] p-4"
                >
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <h4 className="text-sm font-semibold text-content">
                            {editingId ? 'Modifica orario' : 'Aggiungi orario'}
                        </h4>

                        <button
                            type="button"
                            onClick={() => setShowForm(false)}
                            className="rounded-lg p-2 text-content-muted hover:bg-white/10 hover:text-content"
                            aria-label="Chiudi modulo"
                        >
                            <X size={16} />
                        </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <Field label="Giorno">
                            <select
                                className={controlClass}
                                value={draft.day_of_week}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    day_of_week: event.target.value,
                                })}
                            >
                                {weekDays.map((day) => (
                                    <option
                                        key={day.value}
                                        value={day.value}
                                    >
                                        {day.label}
                                    </option>
                                ))}
                            </select>
                        </Field>

                        <Field label="Apertura">
                            <input
                                type="time"
                                required
                                className={controlClass}
                                value={draft.start_time}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    start_time: event.target.value,
                                })}
                            />
                        </Field>

                        <Field label="Chiusura">
                            <input
                                type="time"
                                required
                                className={controlClass}
                                value={draft.end_time}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    end_time: event.target.value,
                                })}
                            />
                        </Field>

                        <Field label="Valido dal (facoltativo)">
                            <input
                                type="date"
                                className={controlClass}
                                value={draft.effective_from}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    effective_from: event.target.value,
                                })}
                            />
                        </Field>

                        <Field label="Valido fino al (facoltativo)">
                            <input
                                type="date"
                                className={controlClass}
                                value={draft.effective_until}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    effective_until: event.target.value,
                                })}
                            />
                        </Field>
                    </div>

                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowForm(false)}
                        >
                            Annulla
                        </Button>

                        <Button
                            type="submit"
                            size="sm"
                            disabled={busy}
                        >
                            Salva orario
                        </Button>
                    </div>
                </form>
            )}

            {items.length === 0 ? (
                <EmptyState message="Non sono ancora stati configurati orari di apertura." />
            ) : (
                <div className="space-y-2">
                    {items.map((item) => (
                        <div
                            key={item.id}
                            className="flex flex-col gap-3 rounded-xl border border-outline bg-white/[0.025] p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-400/10 text-violet-200">
                                    <Clock3 size={18} />
                                </div>

                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-content">
                                        {getWeekDayLabel(item.day_of_week)}
                                        <span className="ml-2 font-medium text-content-muted">
                                            {item.start_time.slice(0, 5)}
                                            {' – '}
                                            {item.end_time.slice(0, 5)}
                                        </span>
                                    </p>

                                    <p className="mt-1 text-[11px] text-content-subtle">
                                        {item.effective_from || 'Senza data iniziale'}
                                        {' · '}
                                        {item.effective_until || 'Senza scadenza'}
                                    </p>
                                </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => startEdit(item)}
                                >
                                    Modifica
                                </Button>

                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => void handleDeactivate(item.id)}
                                >
                                    <Trash2 size={14} />
                                    Disattiva
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

/* =========================================================
 * PROFESSIONAL AVAILABILITY
 * ======================================================= */

interface AvailabilitySectionProps {
    dentists: CalendarDentist[]
    items: ProfessionalAvailability[]
    busy: boolean
    onSave: (
        id: number | null,
        payload: AvailabilityPayload,
    ) => Promise<boolean>
    onDeactivate: (id: number) => Promise<boolean>
}

function AvailabilitySection({
    dentists,
    items,
    busy,
    onSave,
    onDeactivate,
}: AvailabilitySectionProps) {
    const emptyDraft = {
        dentist_id: String(dentists[0]?.id ?? ''),
        day_of_week: '1',
        start_time: '09:00',
        end_time: '13:00',
        effective_from: '',
        effective_until: '',
    }

    const [showForm, setShowForm] = useState(false)
    const [editingId, setEditingId] = useState<number | null>(null)
    const [draft, setDraft] = useState(emptyDraft)

    function startCreate() {
        setEditingId(null)
        setDraft({
            ...emptyDraft,
            dentist_id: String(dentists[0]?.id ?? ''),
        })
        setShowForm(true)
    }

    function startEdit(item: ProfessionalAvailability) {
        setEditingId(item.id)
        setDraft({
            dentist_id: String(item.dentist_id),
            day_of_week: String(item.day_of_week),
            start_time: item.start_time.slice(0, 5),
            end_time: item.end_time.slice(0, 5),
            effective_from: item.effective_from ?? '',
            effective_until: item.effective_until ?? '',
        })
        setShowForm(true)
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        const payload: AvailabilityPayload = {
            dentist_id: Number(draft.dentist_id) || null,
            day_of_week: Number(draft.day_of_week),
            start_time: draft.start_time,
            end_time: draft.end_time,
            effective_from: draft.effective_from || null,
            effective_until: draft.effective_until || null,
        }

        const saved = await onSave(editingId, payload)

        if (saved) {
            setShowForm(false)
            setEditingId(null)
            setDraft(emptyDraft)
        }
    }

    async function handleDeactivate(id: number) {
        if (!window.confirm(
            'Vuoi disattivare questa disponibilità?',
        )) {
            return
        }

        await onDeactivate(id)
    }

    function getDentistName(id: number): string {
        return dentists.find((dentist) => dentist.id === id)?.name
            ?? 'Professionista'
    }

    return (
        <div>
            <SectionHeading
                title="Disponibilità dei professionisti"
                description="Configura i giorni e gli orari in cui ogni professionista può ricevere appuntamenti."
                action={
                    <Button
                        size="sm"
                        onClick={startCreate}
                        disabled={busy || dentists.length === 0}
                    >
                        <Plus size={15} />
                        Nuova disponibilità
                    </Button>
                }
            />

            {dentists.length === 0 && (
                <p className="mb-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs text-amber-100">
                    Non risultano professionisti attivi configurati per questo studio.
                </p>
            )}

            {showForm && (
                <form
                    onSubmit={handleSubmit}
                    className="mb-5 rounded-2xl border border-cyan-300/20 bg-cyan-300/[0.045] p-4"
                >
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <h4 className="text-sm font-semibold text-content">
                            {editingId ? 'Modifica disponibilità' : 'Nuova disponibilità'}
                        </h4>

                        <button
                            type="button"
                            onClick={() => setShowForm(false)}
                            className="rounded-lg p-2 text-content-muted hover:bg-white/10 hover:text-content"
                            aria-label="Chiudi modulo"
                        >
                            <X size={16} />
                        </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <Field label="Professionista">
                            <select
                                required
                                disabled={Boolean(editingId)}
                                className={controlClass}
                                value={draft.dentist_id}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    dentist_id: event.target.value,
                                })}
                            >
                                {dentists.map((dentist) => (
                                    <option
                                        key={dentist.id}
                                        value={dentist.id}
                                    >
                                        {dentist.name}
                                    </option>
                                ))}
                            </select>
                        </Field>

                        <Field label="Giorno">
                            <select
                                className={controlClass}
                                value={draft.day_of_week}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    day_of_week: event.target.value,
                                })}
                            >
                                {weekDays.map((day) => (
                                    <option
                                        key={day.value}
                                        value={day.value}
                                    >
                                        {day.label}
                                    </option>
                                ))}
                            </select>
                        </Field>

                        <Field label="Inizio">
                            <input
                                type="time"
                                required
                                className={controlClass}
                                value={draft.start_time}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    start_time: event.target.value,
                                })}
                            />
                        </Field>

                        <Field label="Fine">
                            <input
                                type="time"
                                required
                                className={controlClass}
                                value={draft.end_time}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    end_time: event.target.value,
                                })}
                            />
                        </Field>

                        <Field label="Valido dal (facoltativo)">
                            <input
                                type="date"
                                className={controlClass}
                                value={draft.effective_from}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    effective_from: event.target.value,
                                })}
                            />
                        </Field>

                        <Field label="Valido fino al (facoltativo)">
                            <input
                                type="date"
                                className={controlClass}
                                value={draft.effective_until}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    effective_until: event.target.value,
                                })}
                            />
                        </Field>
                    </div>

                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowForm(false)}
                        >
                            Annulla
                        </Button>

                        <Button
                            type="submit"
                            size="sm"
                            disabled={busy}
                        >
                            Salva disponibilità
                        </Button>
                    </div>
                </form>
            )}

            {items.length === 0 ? (
                <EmptyState message="Non sono ancora state configurate disponibilità professionali." />
            ) : (
                <div className="space-y-2">
                    {items.map((item) => (
                        <div
                            key={item.id}
                            className="flex flex-col gap-3 rounded-xl border border-outline bg-white/[0.025] p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-200">
                                    <UserRound size={18} />
                                </div>

                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-content">
                                        {getDentistName(item.dentist_id)}
                                    </p>

                                    <p className="mt-1 text-xs text-content-muted">
                                        {getWeekDayLabel(item.day_of_week)}
                                        {' · '}
                                        {item.start_time.slice(0, 5)}
                                        {' – '}
                                        {item.end_time.slice(0, 5)}
                                    </p>

                                    <p className="mt-1 text-[11px] text-content-subtle">
                                        {item.effective_from || 'Senza data iniziale'}
                                        {' · '}
                                        {item.effective_until || 'Senza scadenza'}
                                    </p>
                                </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => startEdit(item)}
                                >
                                    Modifica
                                </Button>

                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => void handleDeactivate(item.id)}
                                >
                                    <Trash2 size={14} />
                                    Disattiva
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

/* =========================================================
 * TIME OFF
 * ======================================================= */

interface TimeOffSectionProps {
    dentists: CalendarDentist[]
    items: ProfessionalTimeOff[]
    timezone: string
    busy: boolean
    onRequest: (payload: TimeOffPayload) => Promise<boolean>
    onReview: (
        id: number,
        decision: 'approved' | 'rejected',
    ) => Promise<boolean>
}

function TimeOffSection({
    dentists,
    items,
    timezone,
    busy,
    onRequest,
    onReview,
}: TimeOffSectionProps) {
    const [showForm, setShowForm] = useState(false)
    const [draft, setDraft] = useState({
        dentist_id: String(dentists[0]?.id ?? ''),
        start_at: '',
        end_at: '',
        type: 'vacation' as TimeOffType,
        reason: '',
    })

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        const payload: TimeOffPayload = {
            dentist_id: Number(draft.dentist_id) || null,
            start_at: toApiDateTime(draft.start_at),
            end_at: toApiDateTime(draft.end_at),
            type: draft.type,
            reason: draft.reason.trim() || null,
        }

        const saved = await onRequest(payload)

        if (saved) {
            setShowForm(false)
            setDraft({
                dentist_id: String(dentists[0]?.id ?? ''),
                start_at: '',
                end_at: '',
                type: 'vacation',
                reason: '',
            })
        }
    }

    function getDentistName(id: number): string {
        return dentists.find((dentist) => dentist.id === id)?.name
            ?? 'Professionista'
    }

    const pendingItems = items.filter((item) => item.status === 'pending')
    const otherItems = items.filter((item) => item.status !== 'pending')

    return (
        <div>
            <SectionHeading
                title="Assenze e richieste"
                description="Registra le assenze dei professionisti e gestisci le richieste ancora in attesa."
                action={
                    <Button
                        size="sm"
                        onClick={() => setShowForm((current) => !current)}
                        disabled={busy || dentists.length === 0}
                    >
                        <Plus size={15} />
                        Richiedi assenza
                    </Button>
                }
            />

            {showForm && (
                <form
                    onSubmit={handleSubmit}
                    className="mb-5 rounded-2xl border border-pink-300/20 bg-pink-300/[0.045] p-4"
                >
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <h4 className="text-sm font-semibold text-content">
                            Nuova richiesta di assenza
                        </h4>

                        <button
                            type="button"
                            onClick={() => setShowForm(false)}
                            className="rounded-lg p-2 text-content-muted hover:bg-white/10 hover:text-content"
                            aria-label="Chiudi modulo"
                        >
                            <X size={16} />
                        </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Professionista">
                            <select
                                required
                                className={controlClass}
                                value={draft.dentist_id}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    dentist_id: event.target.value,
                                })}
                            >
                                {dentists.map((dentist) => (
                                    <option
                                        key={dentist.id}
                                        value={dentist.id}
                                    >
                                        {dentist.name}
                                    </option>
                                ))}
                            </select>
                        </Field>

                        <Field label="Tipo di assenza">
                            <select
                                className={controlClass}
                                value={draft.type}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    type: event.target.value as TimeOffType,
                                })}
                            >
                                {timeOffTypes.map((type) => (
                                    <option
                                        key={type.value}
                                        value={type.value}
                                    >
                                        {type.label}
                                    </option>
                                ))}
                            </select>
                        </Field>

                        <Field label="Inizio assenza">
                            <input
                                type="datetime-local"
                                required
                                className={controlClass}
                                value={draft.start_at}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    start_at: event.target.value,
                                })}
                            />
                        </Field>

                        <Field label="Fine assenza">
                            <input
                                type="datetime-local"
                                required
                                className={controlClass}
                                value={draft.end_at}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    end_at: event.target.value,
                                })}
                            />
                        </Field>

                        <div className="sm:col-span-2">
                            <Field label="Nota (facoltativa)">
                                <input
                                    type="text"
                                    maxLength={255}
                                    className={controlClass}
                                    placeholder="Aggiungi una nota..."
                                    value={draft.reason}
                                    onChange={(event) => setDraft({
                                        ...draft,
                                        reason: event.target.value,
                                    })}
                                />
                            </Field>
                        </div>
                    </div>

                    <p className="mt-3 text-[11px] text-content-subtle">
                        La richiesta viene inviata con stato In attesa e dovrà essere approvata da un utente autorizzato.
                    </p>

                    <div className="mt-4 flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowForm(false)}
                        >
                            Annulla
                        </Button>

                        <Button
                            type="submit"
                            size="sm"
                            disabled={busy}
                        >
                            Invia richiesta
                        </Button>
                    </div>
                </form>
            )}

            {items.length === 0 ? (
                <EmptyState message="Non risultano assenze nel periodo consultato." />
            ) : (
                <div className="space-y-5">
                    {pendingItems.length > 0 && (
                        <div>
                            <div className="mb-2 flex items-center gap-2">
                                <span className="h-2 w-2 rounded-full bg-amber-300" />
                                <h4 className="text-xs font-semibold uppercase tracking-wide text-content-muted">
                                    In attesa di approvazione ({pendingItems.length})
                                </h4>
                            </div>

                            <div className="space-y-2">
                                {pendingItems.map((item) => (
                                    <div
                                        key={item.id}
                                        className="flex flex-col gap-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.035] p-3 lg:flex-row lg:items-center lg:justify-between"
                                    >
                                        <div>
                                            <p className="text-sm font-semibold text-content">
                                                {getDentistName(item.dentist_id)}
                                            </p>

                                            <p className="mt-1 text-xs text-content-muted">
                                                {formatDateTime(item.start_at, timezone)}
                                                {' – '}
                                                {formatDateTime(item.end_at, timezone)}
                                            </p>

                                            <p className="mt-1 text-[11px] text-amber-200">
                                                {item.type
                                                    ? timeOffTypes.find((type) => type.value === item.type)?.label ?? 'Assenza'
                                                    : 'Assenza'}
                                                {item.reason ? ` · ${item.reason}` : ''}
                                            </p>
                                        </div>

                                        <div className="flex shrink-0 flex-wrap gap-2">
                                            <Button
                                                size="sm"
                                                disabled={busy}
                                                onClick={() => void onReview(item.id, 'approved')}
                                            >
                                                <Check size={14} />
                                                Approva
                                            </Button>

                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                disabled={busy}
                                                onClick={() => void onReview(item.id, 'rejected')}
                                            >
                                                Rifiuta
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {otherItems.length > 0 && (
                        <div>
                            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-content-muted">
                                Storico e assenze approvate
                            </h4>

                            <div className="space-y-2">
                                {otherItems.map((item) => (
                                    <div
                                        key={item.id}
                                        className="flex flex-col gap-2 rounded-xl border border-outline bg-white/[0.025] p-3 sm:flex-row sm:items-center sm:justify-between"
                                    >
                                        <div>
                                            <p className="text-sm font-semibold text-content">
                                                {getDentistName(item.dentist_id)}
                                            </p>

                                            <p className="mt-1 text-xs text-content-muted">
                                                {formatDateTime(item.start_at, timezone)}
                                                {' – '}
                                                {formatDateTime(item.end_at, timezone)}
                                            </p>
                                        </div>

                                        <span className={`
                                            w-fit rounded-full px-2.5 py-1 text-[10px] font-semibold
                                            ${item.status === 'approved'
                                                ? 'bg-emerald-400/10 text-emerald-200'
                                                : 'bg-rose-400/10 text-rose-200'
                                            }
                                        `}>
                                            {item.status === 'approved' ? 'Approvata' : 'Rifiutata'}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

/* =========================================================
 * STUDIO CLOSURES
 * ======================================================= */

interface ClosuresSectionProps {
    items: StudioClosure[]
    timezone: string
    busy: boolean
    onSave: (
        id: number | null,
        payload: ClosurePayload,
    ) => Promise<boolean>
    onDeactivate: (id: number) => Promise<boolean>
}

function ClosuresSection({
    items,
    timezone,
    busy,
    onSave,
    onDeactivate,
}: ClosuresSectionProps) {
    const emptyDraft = {
        title: '',
        type: 'special_closure' as StudioClosureType,
        start_at: '',
        end_at: '',
        reason: '',
    }

    const [showForm, setShowForm] = useState(false)
    const [editingId, setEditingId] = useState<number | null>(null)
    const [draft, setDraft] = useState(emptyDraft)

    function startCreate() {
        setEditingId(null)
        setDraft(emptyDraft)
        setShowForm(true)
    }

    function startEdit(item: StudioClosure) {
        setEditingId(item.id)
        setDraft({
            title: item.title,
            type: item.type,
            start_at: toLocalDateTimeInput(item.start_at, timezone),
            end_at: toLocalDateTimeInput(item.end_at, timezone),
            reason: item.reason ?? '',
        })
        setShowForm(true)
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        const payload: ClosurePayload = {
            title: draft.title.trim(),
            type: draft.type,
            start_at: toApiDateTime(draft.start_at),
            end_at: toApiDateTime(draft.end_at),
            reason: draft.reason.trim() || null,
        }

        const saved = await onSave(editingId, payload)

        if (saved) {
            setShowForm(false)
            setEditingId(null)
            setDraft(emptyDraft)
        }
    }

    async function handleDeactivate(id: number) {
        if (!window.confirm(
            'Vuoi disattivare questa chiusura dello studio?',
        )) {
            return
        }

        await onDeactivate(id)
    }

    return (
        <div>
            <SectionHeading
                title="Chiusure e festività"
                description="Registra festività, ferie dello studio e chiusure straordinarie."
                action={
                    <Button
                        size="sm"
                        onClick={startCreate}
                        disabled={busy}
                    >
                        <Plus size={15} />
                        Nuova chiusura
                    </Button>
                }
            />

            {showForm && (
                <form
                    onSubmit={handleSubmit}
                    className="mb-5 rounded-2xl border border-amber-300/20 bg-amber-300/[0.045] p-4"
                >
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <h4 className="text-sm font-semibold text-content">
                            {editingId ? 'Modifica chiusura' : 'Nuova chiusura'}
                        </h4>

                        <button
                            type="button"
                            onClick={() => setShowForm(false)}
                            className="rounded-lg p-2 text-content-muted hover:bg-white/10 hover:text-content"
                            aria-label="Chiudi modulo"
                        >
                            <X size={16} />
                        </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Titolo">
                            <input
                                type="text"
                                required
                                maxLength={150}
                                className={controlClass}
                                placeholder="Es. Chiusura estiva"
                                value={draft.title}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    title: event.target.value,
                                })}
                            />
                        </Field>

                        <Field label="Tipo di chiusura">
                            <select
                                className={controlClass}
                                value={draft.type}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    type: event.target.value as StudioClosureType,
                                })}
                            >
                                {closureTypes.map((type) => (
                                    <option key={type.value} value={type.value}>
                                        {type.label}
                                    </option>
                                ))}
                            </select>
                        </Field>

                        <Field label="Inizio">
                            <input
                                type="datetime-local"
                                required
                                className={controlClass}
                                value={draft.start_at}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    start_at: event.target.value,
                                })}
                            />
                        </Field>

                        <Field label="Fine">
                            <input
                                type="datetime-local"
                                required
                                className={controlClass}
                                value={draft.end_at}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    end_at: event.target.value,
                                })}
                            />
                        </Field>

                        <div className="sm:col-span-2">
                            <Field label="Nota (facoltativa)">
                                <input
                                    type="text"
                                    maxLength={255}
                                    className={controlClass}
                                    placeholder="Motivo o informazioni aggiuntive..."
                                    value={draft.reason}
                                    onChange={(event) => setDraft({
                                        ...draft,
                                        reason: event.target.value,
                                    })}
                                />
                            </Field>
                        </div>
                    </div>

                    <div className="mt-4 flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowForm(false)}
                        >
                            Annulla
                        </Button>

                        <Button
                            type="submit"
                            size="sm"
                            disabled={busy}
                        >
                            Salva chiusura
                        </Button>
                    </div>
                </form>
            )}

            {items.length === 0 ? (
                <EmptyState message="Non risultano chiusure dello studio nel periodo consultato." />
            ) : (
                <div className="space-y-2">
                    {items.map((item) => (
                        <div
                            key={item.id}
                            className="flex flex-col gap-3 rounded-xl border border-outline bg-white/[0.025] p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-200">
                                    <CalendarDays size={18} />
                                </div>

                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-content">
                                        {item.title}
                                    </p>

                                    <p className="mt-1 text-xs text-content-muted">
                                        {formatDateTime(item.start_at, timezone)}
                                        {' – '}
                                        {formatDateTime(item.end_at, timezone)}
                                    </p>

                                    <p className="mt-1 text-[11px] text-content-subtle">
                                        {closureTypes.find((type) => type.value === item.type)?.label ?? 'Chiusura'}
                                        {item.reason ? ` · ${item.reason}` : ''}
                                    </p>
                                </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => startEdit(item)}
                                >
                                    Modifica
                                </Button>

                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => void handleDeactivate(item.id)}
                                >
                                    <Trash2 size={14} />
                                    Disattiva
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

/* =========================================================
 * ROOM BLOCKS
 * ======================================================= */

interface RoomBlocksSectionProps {
    rooms: CalendarRoom[]
    items: RoomBlock[]
    timezone: string
    busy: boolean
    onCreate: (payload: RoomBlockPayload) => Promise<boolean>
    onUpdate: (
        id: number,
        payload: RoomBlockUpdatePayload,
    ) => Promise<boolean>
    onCancel: (id: number) => Promise<boolean>
}

function RoomBlocksSection({
    rooms,
    items,
    timezone,
    busy,
    onCreate,
    onUpdate,
    onCancel,
}: RoomBlocksSectionProps) {
    const emptyDraft = {
        room_id: String(rooms[0]?.id ?? ''),
        start_at: '',
        end_at: '',
        type: 'maintenance' as RoomBlockType,
        reason: '',
    }

    const [showForm, setShowForm] = useState(false)
    const [editingId, setEditingId] = useState<number | null>(null)
    const [draft, setDraft] = useState(emptyDraft)

    function startCreate() {
        setEditingId(null)
        setDraft({
            ...emptyDraft,
            room_id: String(rooms[0]?.id ?? ''),
        })
        setShowForm(true)
    }

    function startEdit(item: RoomBlock) {
        setEditingId(item.id)
        setDraft({
            room_id: String(item.room_id),
            start_at: toLocalDateTimeInput(item.start_at, timezone),
            end_at: toLocalDateTimeInput(item.end_at, timezone),
            type: item.type,
            reason: item.reason ?? '',
        })
        setShowForm(true)
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        if (editingId === null) {
            const payload: RoomBlockPayload = {
                room_id: Number(draft.room_id),
                start_at: toApiDateTime(draft.start_at),
                end_at: toApiDateTime(draft.end_at),
                type: draft.type,
                reason: draft.reason.trim() || null,
            }

            const saved = await onCreate(payload)

            if (saved) {
                setShowForm(false)
                setDraft(emptyDraft)
            }

            return
        }

        const payload: RoomBlockUpdatePayload = {
            start_at: toApiDateTime(draft.start_at),
            end_at: toApiDateTime(draft.end_at),
            type: draft.type,
            reason: draft.reason.trim() || null,
        }

        const saved = await onUpdate(editingId, payload)

        if (saved) {
            setShowForm(false)
            setEditingId(null)
            setDraft(emptyDraft)
        }
    }

    async function handleCancel(id: number) {
        if (!window.confirm(
            'Vuoi annullare questo blocco della sala?',
        )) {
            return
        }

        await onCancel(id)
    }

    return (
        <div>
            <SectionHeading
                title="Blocchi delle sale"
                description="Rendi temporaneamente indisponibili le sale per manutenzione, riparazione o pulizia."
                action={
                    <Button
                        size="sm"
                        onClick={startCreate}
                        disabled={busy || rooms.length === 0}
                    >
                        <Plus size={15} />
                        Blocca sala
                    </Button>
                }
            />

            {rooms.length === 0 && (
                <p className="mb-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs text-amber-100">
                    Non risultano sale attive per questo studio.
                </p>
            )}

            {showForm && (
                <form
                    onSubmit={handleSubmit}
                    className="mb-5 rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.045] p-4"
                >
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <h4 className="text-sm font-semibold text-content">
                            {editingId ? 'Modifica blocco' : 'Nuovo blocco sala'}
                        </h4>

                        <button
                            type="button"
                            onClick={() => setShowForm(false)}
                            className="rounded-lg p-2 text-content-muted hover:bg-white/10 hover:text-content"
                            aria-label="Chiudi modulo"
                        >
                            <X size={16} />
                        </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Sala">
                            <select
                                required
                                disabled={Boolean(editingId)}
                                className={controlClass}
                                value={draft.room_id}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    room_id: event.target.value,
                                })}
                            >
                                {rooms.map((room) => (
                                    <option key={room.id} value={room.id}>
                                        {room.name}
                                    </option>
                                ))}
                            </select>
                        </Field>

                        <Field label="Tipo di blocco">
                            <select
                                className={controlClass}
                                value={draft.type}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    type: event.target.value as RoomBlockType,
                                })}
                            >
                                {roomBlockTypes.map((type) => (
                                    <option key={type.value} value={type.value}>
                                        {type.label}
                                    </option>
                                ))}
                            </select>
                        </Field>

                        <Field label="Inizio">
                            <input
                                type="datetime-local"
                                required
                                className={controlClass}
                                value={draft.start_at}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    start_at: event.target.value,
                                })}
                            />
                        </Field>

                        <Field label="Fine">
                            <input
                                type="datetime-local"
                                required
                                className={controlClass}
                                value={draft.end_at}
                                onChange={(event) => setDraft({
                                    ...draft,
                                    end_at: event.target.value,
                                })}
                            />
                        </Field>

                        <div className="sm:col-span-2">
                            <Field label="Nota (facoltativa)">
                                <input
                                    type="text"
                                    maxLength={255}
                                    className={controlClass}
                                    placeholder="Motivo del blocco..."
                                    value={draft.reason}
                                    onChange={(event) => setDraft({
                                        ...draft,
                                        reason: event.target.value,
                                    })}
                                />
                            </Field>
                        </div>
                    </div>

                    <div className="mt-4 flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowForm(false)}
                        >
                            Annulla
                        </Button>

                        <Button
                            type="submit"
                            size="sm"
                            disabled={busy}
                        >
                            Salva blocco
                        </Button>
                    </div>
                </form>
            )}

            {items.length === 0 ? (
                <EmptyState message="Non risultano blocchi attivi delle sale nel periodo consultato." />
            ) : (
                <div className="space-y-2">
                    {items.map((item) => (
                        <div
                            key={item.id}
                            className="flex flex-col gap-3 rounded-xl border border-outline bg-white/[0.025] p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-200">
                                    <DoorClosed size={18} />
                                </div>

                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-content">
                                        {item.room_name || 'Sala'}
                                    </p>

                                    <p className="mt-1 text-xs text-content-muted">
                                        {formatDateTime(item.start_at, timezone)}
                                        {' – '}
                                        {formatDateTime(item.end_at, timezone)}
                                    </p>

                                    <p className="mt-1 text-[11px] text-content-subtle">
                                        {roomBlockTypes.find((type) => type.value === item.type)?.label ?? 'Blocco'}
                                        {item.reason ? ` · ${item.reason}` : ''}
                                    </p>
                                </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => startEdit(item)}
                                >
                                    Modifica
                                </Button>

                                <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => void handleCancel(item.id)}
                                >
                                    <X size={14} />
                                    Annulla blocco
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

/* =========================================================
 * MAIN SCHEDULE MANAGEMENT PANEL
 * ======================================================= */

export function ScheduleManagementPanel({
    timezone,
}: ScheduleManagementPanelProps) {
    const [activeSection, setActiveSection] =
        useState<SectionKey>('hours')

    const [schedule, setSchedule] =
        useState<ScheduleResponse | null>(null)

    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)
    const [refreshKey, setRefreshKey] = useState(0)

    const filters = useMemo(() => {
        const from = getDateKey(new Date(), timezone)

        return {
            from,
            to: addDays(from, 60),
        }
    }, [timezone])

    useEffect(() => {
        let active = true

        async function load() {
            setLoading(true)
            setError(null)

            try {
                const response = await getSchedule(filters)

                if (active) {
                    setSchedule(response)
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

        void load()

        return () => {
            active = false
        }
    }, [filters, refreshKey])

    async function runMutation(
        operation: () => Promise<unknown>,
        successMessage: string,
    ): Promise<boolean> {
        setBusy(true)
        setError(null)
        setSuccess(null)

        try {
            await operation()

            const refreshedSchedule = await getSchedule(filters)
            setSchedule(refreshedSchedule)
            setSuccess(successMessage)

            return true
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
            return false
        } finally {
            setBusy(false)
        }
    }

    const saveBusinessHour = (
        id: number | null,
        payload: BusinessHourPayload,
    ) => runMutation(
        () => id
            ? updateBusinessHour(id, payload)
            : createBusinessHour(payload),
        id
            ? 'Orario di apertura aggiornato.'
            : 'Orario di apertura creato.',
    )

    const removeBusinessHour = (id: number) => runMutation(
        () => deactivateBusinessHour(id),
        'Orario di apertura disattivato.',
    )

    const saveAvailability = (
        id: number | null,
        payload: AvailabilityPayload,
    ) => runMutation(
        () => id
            ? updateAvailability(id, payload)
            : createAvailability(payload),
        id
            ? 'Disponibilità aggiornata.'
            : 'Disponibilità creata.',
    )

    const removeAvailability = (id: number) => runMutation(
        () => deactivateAvailability(id),
        'Disponibilità disattivata.',
    )

    const createTimeOffRequest = (payload: TimeOffPayload) =>
        runMutation(
            () => requestTimeOff(payload),
            'Richiesta di assenza inviata.',
        )

    const reviewAbsence = (
        id: number,
        decision: 'approved' | 'rejected',
    ) => runMutation(
        () => reviewTimeOff(id, { decision }),
        decision === 'approved'
            ? 'Richiesta di assenza approvata.'
            : 'Richiesta di assenza rifiutata.',
    )

    const saveClosure = (
        id: number | null,
        payload: ClosurePayload,
    ) => runMutation(
        () => id
            ? updateClosure(id, payload)
            : createClosure(payload),
        id
            ? 'Chiusura aggiornata.'
            : 'Chiusura creata.',
    )

    const removeClosure = (id: number) => runMutation(
        () => deactivateClosure(id),
        'Chiusura disattivata.',
    )

    const addRoomBlock = (payload: RoomBlockPayload) =>
        runMutation(
            () => createRoomBlock(payload),
            'Blocco della sala creato.',
        )

    const editRoomBlock = (
        id: number,
        payload: RoomBlockUpdatePayload,
    ) => runMutation(
        () => updateRoomBlock(id, payload),
        'Blocco della sala aggiornato.',
    )

    const removeRoomBlock = (id: number) => runMutation(
        () => cancelRoomBlock(id),
        'Blocco della sala annullato.',
    )

    return (
        <section className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet-300">
                        Configurazione operativa
                    </p>

                    <h2 className="mt-1 text-xl font-bold text-content">
                        Orari e disponibilità
                    </h2>

                    <p className="mt-1 max-w-2xl text-sm text-content-muted">
                        Gestisci turni, assenze, chiusure dello studio e disponibilità delle sale.
                    </p>
                </div>

                <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setRefreshKey((current) => current + 1)}
                    disabled={loading || busy}
                >
                    <RefreshCw
                        size={14}
                        className={loading ? 'animate-spin' : ''}
                    />
                    Aggiorna dati
                </Button>
            </div>

            <div className="glass-panel rounded-2xl p-2">
                <div className="flex flex-wrap gap-1">
                    {tabs.map((tab) => {
                        const Icon = tab.icon
                        const selected = activeSection === tab.key

                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => {
                                    setActiveSection(tab.key)
                                    setError(null)
                                    setSuccess(null)
                                }}
                                aria-pressed={selected}
                                className={`
                                    flex min-h-10 items-center gap-2 rounded-xl px-3 py-2
                                    text-xs font-semibold transition
                                    ${selected
                                        ? 'border border-white/20 bg-gradient-to-r from-violet-300/20 to-cyan-300/15 text-content shadow-sm'
                                        : 'border border-transparent text-content-muted hover:bg-white/[0.06] hover:text-content'
                                    }
                                `}
                            >
                                <Icon size={15} />
                                {tab.label}
                            </button>
                        )
                    })}
                </div>
            </div>

            {error && (
                <div className="flex items-start gap-3 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-4">
                    <AlertCircle
                        size={18}
                        className="mt-0.5 shrink-0 text-rose-300"
                    />

                    <div>
                        <p className="text-sm font-semibold text-rose-100">
                            Operazione non completata
                        </p>
                        <p className="mt-1 text-xs leading-5 text-rose-200/80">
                            {error}
                        </p>
                    </div>
                </div>
            )}

            {success && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-300/20 bg-emerald-300/[0.06] px-4 py-3 text-xs font-medium text-emerald-100">
                    <Check size={16} />
                    {success}
                </div>
            )}

            <div className="glass-panel min-h-72 rounded-2xl p-4 sm:p-5">
                {loading && !schedule ? (
                    <div className="flex min-h-60 flex-col items-center justify-center text-center">
                        <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />
                        <p className="mt-4 text-sm font-semibold text-content">
                            Caricamento disponibilità
                        </p>
                        <p className="mt-1 text-xs text-content-subtle">
                            Stiamo recuperando la configurazione dello studio.
                        </p>
                    </div>
                ) : !schedule ? (
                    <div className="flex min-h-60 flex-col items-center justify-center text-center">
                        <AlertCircle size={22} className="text-rose-300" />
                        <p className="mt-3 text-sm font-semibold text-content">
                            Dati non disponibili
                        </p>
                        <p className="mt-1 text-xs text-content-muted">
                            Controlla la connessione e riprova.
                        </p>
                        <Button
                            size="sm"
                            variant="secondary"
                            className="mt-4"
                            onClick={() => setRefreshKey((current) => current + 1)}
                        >
                            Riprova
                        </Button>
                    </div>
                ) : (
                    <>
                        {activeSection === 'hours' && (
                            <BusinessHoursSection
                                items={schedule.business_hours}
                                busy={busy}
                                onSave={saveBusinessHour}
                                onDeactivate={removeBusinessHour}
                            />
                        )}

                        {activeSection === 'availability' && (
                            <AvailabilitySection
                                dentists={schedule.dentists}
                                items={schedule.availabilities}
                                busy={busy}
                                onSave={saveAvailability}
                                onDeactivate={removeAvailability}
                            />
                        )}

                        {activeSection === 'time-off' && (
                            <TimeOffSection
                                dentists={schedule.dentists}
                                items={schedule.time_off}
                                timezone={schedule.tenant.timezone || timezone}
                                busy={busy}
                                onRequest={createTimeOffRequest}
                                onReview={reviewAbsence}
                            />
                        )}

                        {activeSection === 'closures' && (
                            <ClosuresSection
                                items={schedule.closures}
                                timezone={schedule.tenant.timezone || timezone}
                                busy={busy}
                                onSave={saveClosure}
                                onDeactivate={removeClosure}
                            />
                        )}

                        {activeSection === 'rooms' && (
                            <RoomBlocksSection
                                rooms={schedule.rooms}
                                items={schedule.room_blocks}
                                timezone={schedule.tenant.timezone || timezone}
                                busy={busy}
                                onCreate={addRoomBlock}
                                onUpdate={editRoomBlock}
                                onCancel={removeRoomBlock}
                            />
                        )}
                    </>
                )}
            </div>

            <p className="text-[11px] leading-5 text-content-subtle">
                Intervallo consultato: da {filters.from} a {filters.to}.
                Gli orari e le date vengono gestiti secondo il fuso orario dello studio ({timezone}).
            </p>
        </section>
    )
}