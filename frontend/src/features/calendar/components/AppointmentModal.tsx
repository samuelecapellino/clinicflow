import { useEffect, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import {
    AlertCircle,
    CalendarDays,
    Clock,
    HardDrive,
    Search,
    UserRound,
    X,
} from 'lucide-react'

import { Button } from '../../../components/ui/button'

import {
    createAppointment,
    searchPatients,
} from '../services/calendarServices'

import {
    getEquipments,
} from '../../resources/services/resourceService'

import type {
    CalendarDentist,
    CalendarRoom,
    PatientSearchResult,
} from '../types/calendar'

import type {
    Equipment,
} from '../../resources/types/resources'

interface TreatmentOption {
    id: number
    name: string
    duration_minutes: number
    price: number
}

interface AppointmentModalProps {
    initialDate: string
    timezone: string
    dentists: CalendarDentist[]
    rooms: CalendarRoom[]
    treatments: TreatmentOption[]
    onClose: () => void
    onSaved: () => void
}

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

function getErrorMessage(
    error: unknown,
    fallback = 'Non è stato possibile completare l’operazione.',
): string {
    if (isAxiosError<ApiError>(error)) {
        const validationMessages = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()

        return (
            validationMessages[0]
            ?? error.response?.data?.message
            ?? fallback
        )
    }

    return error instanceof Error
        ? error.message
        : 'Si è verificato un errore imprevisto.'
}

function addMinutesToTime(
    time: string,
    minutesToAdd: number,
): string {
    const [hours, minutes] = time.split(':').map(Number)

    const totalMinutes = hours * 60 + minutes + minutesToAdd

    if (totalMinutes >= 1440) {
        return ''
    }

    const newHours = Math.floor(totalMinutes / 60)
    const newMinutes = totalMinutes % 60

    return [
        String(newHours).padStart(2, '0'),
        String(newMinutes).padStart(2, '0'),
    ].join(':')
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

export function AppointmentModal({
    initialDate,
    timezone,
    dentists,
    rooms,
    treatments,
    onClose,
    onSaved,
}: AppointmentModalProps) {
    const [patientSearch, setPatientSearch] = useState('')
    const [patients, setPatients] = useState<PatientSearchResult[]>([])
    const [selectedPatient, setSelectedPatient] =
        useState<PatientSearchResult | null>(null)

    const [searchLoading, setSearchLoading] = useState(false)
    const [searchError, setSearchError] = useState<string | null>(null)

    const [dentistId, setDentistId] = useState(
        dentists[0]?.id.toString() ?? '',
    )

    const [roomId, setRoomId] = useState('')
    const [treatmentId, setTreatmentId] = useState('')

    const [date, setDate] = useState(initialDate)
    const [startTime, setStartTime] = useState('09:00')
    const [endTime, setEndTime] = useState('09:30')

    const [title, setTitle] = useState('')
    const [notes, setNotes] = useState('')

    const [equipments, setEquipments] = useState<Equipment[]>([])
    const [selectedEquipmentIds, setSelectedEquipmentIds] =
        useState<number[]>([])

    const [equipmentLoading, setEquipmentLoading] = useState(true)
    const [equipmentLoadError, setEquipmentLoadError] =
        useState<string | null>(null)

    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const selectedTreatment = treatments.find(
        (treatment) => treatment.id === Number(treatmentId),
    )

    /*
     * Load all equipment belonging to the active tenant.
     * The backend limits each page to 100 records, so additional pages
     * are loaded when necessary.
     */
    useEffect(() => {
        let active = true

        async function loadEquipments() {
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
                    setEquipments(allEquipments)
                }
            } catch (requestError: unknown) {
                if (active) {
                    setEquipments([])

                    setEquipmentLoadError(
                        getErrorMessage(
                            requestError,
                            'Non è stato possibile caricare il catalogo delle attrezzature.',
                        ),
                    )
                }
            } finally {
                if (active) {
                    setEquipmentLoading(false)
                }
            }
        }

        void loadEquipments()

        return () => {
            active = false
        }
    }, [])

    /*
     * Equipment compatibility:
     * - unassigned equipment can be used in any room;
     * - room-bound equipment can only be used in its assigned room;
     * - only operational equipment can be selected.
     */
    const selectedRoomId = roomId
        ? Number(roomId)
        : null

    const compatibleEquipments = equipments.filter((equipment) => {
        if (equipment.status !== 'operational') {
            return false
        }

        if (equipment.room_id === null) {
            return true
        }

        return (
            selectedRoomId !== null
            && equipment.room_id === selectedRoomId
        )
    })

    /*
     * Remove selected equipment when it becomes incompatible
     * after changing the appointment room.
     */
    useEffect(() => {
        setSelectedEquipmentIds((currentIds) =>
            currentIds.filter((id) =>
                compatibleEquipments.some(
                    (equipment) => equipment.id === id,
                ),
            ),
        )
    }, [roomId, equipments])

    /*
     * Search patients belonging to the active tenant.
     * Requests are delayed slightly to avoid searching on every keystroke.
     */
    useEffect(() => {
        const query = patientSearch.trim()

        if (selectedPatient || query.length < 2) {
            setPatients([])
            setSearchError(null)
            setSearchLoading(false)
            return
        }

        let active = true

        const timeout = window.setTimeout(async () => {
            setSearchLoading(true)
            setSearchError(null)

            try {
                const results = await searchPatients(query)

                if (active) {
                    setPatients(results)
                }
            } catch (requestError: unknown) {
                if (active) {
                    setPatients([])
                    setSearchError(getErrorMessage(requestError))
                }
            } finally {
                if (active) {
                    setSearchLoading(false)
                }
            }
        }, 350)

        return () => {
            active = false
            window.clearTimeout(timeout)
        }
    }, [patientSearch, selectedPatient])

    /*
     * A selected treatment determines the appointment duration.
     */
    useEffect(() => {
        if (selectedTreatment) {
            setEndTime(
                addMinutesToTime(
                    startTime,
                    selectedTreatment.duration_minutes,
                ),
            )
        }
    }, [startTime, treatmentId])

    function selectPatient(patient: PatientSearchResult) {
        setSelectedPatient(patient)

        setPatientSearch(
            `${patient.first_name} ${patient.last_name}`,
        )

        setPatients([])
        setSearchError(null)
    }

    function removePatient() {
        setSelectedPatient(null)
        setPatientSearch('')
        setPatients([])
    }

    function toggleEquipment(equipmentId: number) {
        setSelectedEquipmentIds((currentIds) =>
            currentIds.includes(equipmentId)
                ? currentIds.filter((id) => id !== equipmentId)
                : [...currentIds, equipmentId],
        )
    }

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault()

        setError(null)

        if (!selectedPatient) {
            setError('Seleziona un paziente prima di continuare.')
            return
        }

        if (!dentistId) {
            setError('Seleziona il professionista.')
            return
        }

        if (!date || !startTime || !endTime) {
            setError('Completa data e orario.')
            return
        }

        if (endTime <= startTime) {
            setError('L’orario di fine deve essere successivo all’inizio.')
            return
        }

        if (selectedTreatment) {
            const startMinutes =
                Number(startTime.slice(0, 2)) * 60
                + Number(startTime.slice(3, 5))

            const endMinutes =
                Number(endTime.slice(0, 2)) * 60
                + Number(endTime.slice(3, 5))

            if (
                endMinutes - startMinutes
                !== selectedTreatment.duration_minutes
            ) {
                setError(
                    'La durata dell’appuntamento deve corrispondere al trattamento selezionato.',
                )
                return
            }
        }

        const hasIncompatibleEquipment = selectedEquipmentIds.some(
            (id) => !compatibleEquipments.some(
                (equipment) => equipment.id === id,
            ),
        )

        if (hasIncompatibleEquipment) {
            setError(
                'Una o più attrezzature selezionate non sono più compatibili con la sala o non sono operative. Controlla la selezione.',
            )
            return
        }

        setSubmitting(true)

        try {
            await createAppointment({
                patient_id: selectedPatient.id,
                dentist_id: Number(dentistId),

                room_id: roomId
                    ? Number(roomId)
                    : null,

                equipment_ids: selectedEquipmentIds,

                start_at: `${date} ${startTime}:00`,
                end_at: `${date} ${endTime}:00`,

                title: title.trim() || null,
                notes: notes.trim() || null,

                treatments: selectedTreatment
                    ? [
                        {
                            treatment_id: selectedTreatment.id,
                            quantity: 1,
                        },
                    ]
                    : [],
            })

            onSaved()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-3 backdrop-blur-md sm:p-6"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !submitting) {
                    onClose()
                }
            }}
        >
            <div className="glass-panel my-auto w-full max-w-2xl overflow-hidden rounded-3xl shadow-2xl shadow-black/40">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-violet-400/15 via-transparent to-cyan-400/10 px-5 py-5 sm:px-7">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-300/25 bg-violet-400/15 text-violet-200">
                            <CalendarDays size={21} />
                        </div>

                        <div>
                            <h2 className="text-lg font-bold text-content">
                                Nuovo appuntamento
                            </h2>

                            <p className="mt-1 text-xs text-content-subtle">
                                Inserisci i dettagli della visita.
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
                    <div className="max-h-[70vh] space-y-5 overflow-y-auto p-5 sm:p-7">
                        {/* Patient */}
                        <section>
                            <label className="mb-2 flex items-center gap-2 text-sm font-semibold text-content">
                                <UserRound
                                    size={16}
                                    className="text-violet-300"
                                />
                                Paziente *
                            </label>

                            <div className="relative">
                                <div className="relative">
                                    <Search
                                        size={17}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-content-subtle"
                                    />

                                    <input
                                        type="text"
                                        value={patientSearch}
                                        onChange={(event) => {
                                            setPatientSearch(event.target.value)
                                            setSelectedPatient(null)
                                        }}
                                        placeholder="Cerca per nome o numero paziente..."
                                        className={`${inputClass} pl-10`}
                                        autoComplete="off"
                                        required
                                    />
                                </div>

                                {selectedPatient && (
                                    <div className="mt-2 flex items-center justify-between rounded-xl border border-emerald-300/20 bg-emerald-400/10 p-3">
                                        <div>
                                            <p className="text-sm font-semibold text-emerald-100">
                                                {selectedPatient.first_name}{' '}
                                                {selectedPatient.last_name}
                                            </p>

                                            <p className="mt-1 text-xs text-emerald-200/70">
                                                {selectedPatient.patient_number}
                                            </p>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={removePatient}
                                            className="text-xs font-semibold text-emerald-100 hover:text-white"
                                        >
                                            Cambia
                                        </button>
                                    </div>
                                )}

                                {!selectedPatient && patients.length > 0 && (
                                    <div className="absolute left-0 right-0 top-full z-20 mt-2 max-h-52 overflow-y-auto rounded-xl border border-white/15 bg-[#20264b] p-1 shadow-xl">
                                        {patients.map((patient) => (
                                            <button
                                                key={patient.id}
                                                type="button"
                                                onClick={() => selectPatient(patient)}
                                                className="w-full rounded-lg px-3 py-3 text-left transition hover:bg-white/10"
                                            >
                                                <p className="text-sm font-semibold text-content">
                                                    {patient.first_name}{' '}
                                                    {patient.last_name}
                                                </p>

                                                <p className="mt-1 text-xs text-content-subtle">
                                                    {patient.patient_number}
                                                </p>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {searchLoading && (
                                    <p className="mt-2 text-xs text-content-subtle">
                                        Ricerca pazienti in corso...
                                    </p>
                                )}

                                {!selectedPatient
                                    && patientSearch.trim().length >= 2
                                    && !searchLoading
                                    && patients.length === 0
                                    && !searchError && (
                                        <p className="mt-2 text-xs text-content-subtle">
                                            Nessun paziente trovato.
                                        </p>
                                    )}

                                {searchError && (
                                    <p className="mt-2 text-xs text-rose-200">
                                        {searchError}
                                    </p>
                                )}

                                <p className="mt-2 text-[11px] text-content-subtle">
                                    Inserisci almeno due caratteri per avviare la ricerca.
                                </p>
                            </div>
                        </section>

                        {/* Professional and room */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <label>
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Professionista *
                                </span>

                                <select
                                    className={inputClass}
                                    value={dentistId}
                                    onChange={(event) =>
                                        setDentistId(event.target.value)
                                    }
                                    required
                                >
                                    <option value="">
                                        Seleziona professionista
                                    </option>

                                    {dentists.map((dentist) => (
                                        <option
                                            key={dentist.id}
                                            value={dentist.id}
                                        >
                                            {dentist.name}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label>
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Sala
                                </span>

                                <select
                                    className={inputClass}
                                    value={roomId}
                                    onChange={(event) =>
                                        setRoomId(event.target.value)
                                    }
                                >
                                    <option value="">
                                        Nessuna sala specifica
                                    </option>

                                    {rooms.map((room) => (
                                        <option
                                            key={room.id}
                                            value={room.id}
                                        >
                                            {room.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>

                        {/* Equipment */}
                        <section className="space-y-3">
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <HardDrive
                                        size={16}
                                        className="text-cyan-200"
                                    />

                                    <h3 className="text-sm font-semibold text-content">
                                        Attrezzature
                                    </h3>
                                </div>

                                <span className="rounded-full border border-cyan-300/15 bg-cyan-400/10 px-2.5 py-1 text-[10px] font-semibold text-cyan-200">
                                    {selectedEquipmentIds.length} selezionate
                                </span>
                            </div>

                            <p className="text-xs leading-5 text-content-muted">
                                Seleziona le risorse necessarie per l'appuntamento.
                                Sono disponibili soltanto le attrezzature operative
                                compatibili con la sala scelta.
                            </p>

                            {equipmentLoading && (
                                <div className="rounded-xl border border-white/10 bg-white/[0.035] p-4">
                                    <p className="text-xs text-content-subtle">
                                        Caricamento attrezzature in corso...
                                    </p>
                                </div>
                            )}

                            {!equipmentLoading && equipmentLoadError && (
                                <div className="flex items-start gap-2 rounded-xl border border-amber-300/20 bg-amber-400/[0.07] p-3">
                                    <AlertCircle
                                        size={16}
                                        className="mt-0.5 shrink-0 text-amber-200"
                                    />

                                    <div>
                                        <p className="text-xs font-semibold text-amber-100">
                                            Catalogo non disponibile
                                        </p>

                                        <p className="mt-1 text-xs leading-5 text-amber-100/70">
                                            {equipmentLoadError}
                                        </p>

                                        <p className="mt-1 text-xs leading-5 text-content-subtle">
                                            Puoi comunque creare l'appuntamento senza assegnare attrezzature.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {!equipmentLoading
                                && !equipmentLoadError
                                && compatibleEquipments.length === 0 && (
                                    <div className="rounded-xl border border-white/10 bg-white/[0.035] p-4">
                                        <p className="text-xs font-semibold text-content">
                                            Nessuna attrezzatura disponibile
                                        </p>

                                        <p className="mt-1 text-xs leading-5 text-content-subtle">
                                            {equipments.length === 0
                                                ? 'Non risultano attrezzature registrate nel catalogo.'
                                                : 'Non ci sono attrezzature operative compatibili con la sala selezionata.'
                                            }
                                        </p>
                                    </div>
                                )}

                            {!equipmentLoading
                                && !equipmentLoadError
                                && compatibleEquipments.length > 0 && (
                                    <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.025] p-3">
                                        {compatibleEquipments.map((equipment) => {
                                            const isSelected =
                                                selectedEquipmentIds.includes(
                                                    equipment.id,
                                                )

                                            return (
                                                <label
                                                    key={equipment.id}
                                                    className={`
                                                        flex cursor-pointer items-center gap-3 rounded-xl
                                                        border p-3 transition
                                                        ${isSelected
                                                            ? 'border-cyan-300/30 bg-cyan-400/[0.08]'
                                                            : 'border-white/[0.06] bg-white/[0.025] hover:bg-white/[0.055]'
                                                        }
                                                    `}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() =>
                                                            toggleEquipment(equipment.id)
                                                        }
                                                        disabled={submitting}
                                                        className="h-4 w-4 shrink-0 accent-cyan-400"
                                                    />

                                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-300/15 bg-cyan-400/10 text-cyan-200">
                                                        <HardDrive size={16} />
                                                    </div>

                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate text-xs font-semibold text-content">
                                                            {equipment.name}
                                                        </p>

                                                        <p className="mt-1 truncate text-[10px] text-content-subtle">
                                                            {equipment.code}
                                                            {' · '}
                                                            {equipment.category}
                                                        </p>
                                                    </div>

                                                    <span className="shrink-0 rounded-full border border-emerald-300/15 bg-emerald-400/10 px-2 py-1 text-[9px] font-semibold text-emerald-200">
                                                        Operativa
                                                    </span>
                                                </label>
                                            )
                                        })}
                                    </div>
                                )}

                            {!equipmentLoading
                                && !equipmentLoadError
                                && compatibleEquipments.length > 0 && (
                                    <p className="text-[11px] text-content-subtle">
                                        Le attrezzature assegnate a una sala specifica
                                        sono selezionabili soltanto per gli appuntamenti
                                        di quella sala. Le risorse senza sala dedicata
                                        possono essere condivise.
                                    </p>
                                )}
                        </section>

                        {/* Treatment */}
                        <label className="block">
                            <span className="mb-2 block text-sm font-semibold text-content">
                                Trattamento
                            </span>

                            <select
                                className={inputClass}
                                value={treatmentId}
                                onChange={(event) =>
                                    setTreatmentId(event.target.value)
                                }
                            >
                                <option value="">
                                    Nessun trattamento specifico
                                </option>

                                {treatments.map((treatment) => (
                                    <option
                                        key={treatment.id}
                                        value={treatment.id}
                                    >
                                        {treatment.name} ·{' '}
                                        {treatment.duration_minutes} min
                                    </option>
                                ))}
                            </select>

                            {selectedTreatment && (
                                <p className="mt-2 text-xs text-cyan-200">
                                    Durata impostata automaticamente:{' '}
                                    {selectedTreatment.duration_minutes} minuti.
                                </p>
                            )}
                        </label>

                        {/* Date and time */}
                        <section>
                            <label className="mb-2 flex items-center gap-2 text-sm font-semibold text-content">
                                <Clock
                                    size={16}
                                    className="text-cyan-200"
                                />
                                Data e orario
                            </label>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <label>
                                    <span className="mb-1.5 block text-xs text-content-muted">
                                        Data *
                                    </span>

                                    <input
                                        type="date"
                                        value={date}
                                        onChange={(event) =>
                                            setDate(event.target.value)
                                        }
                                        className={inputClass}
                                        required
                                    />
                                </label>

                                <label>
                                    <span className="mb-1.5 block text-xs text-content-muted">
                                        Inizio *
                                    </span>

                                    <input
                                        type="time"
                                        value={startTime}
                                        onChange={(event) =>
                                            setStartTime(event.target.value)
                                        }
                                        className={inputClass}
                                        required
                                    />
                                </label>

                                <label>
                                    <span className="mb-1.5 block text-xs text-content-muted">
                                        Fine *
                                    </span>

                                    <input
                                        type="time"
                                        value={endTime}
                                        onChange={(event) =>
                                            setEndTime(event.target.value)
                                        }
                                        className={inputClass}
                                        required
                                        readOnly={Boolean(selectedTreatment)}
                                    />
                                </label>
                            </div>

                            <p className="mt-2 text-[11px] text-content-subtle">
                                Orario dello studio: {timezone}.
                            </p>
                        </section>

                        {/* Title and notes */}
                        <label className="block">
                            <span className="mb-2 block text-sm font-semibold text-content">
                                Titolo appuntamento
                            </span>

                            <input
                                type="text"
                                value={title}
                                onChange={(event) =>
                                    setTitle(event.target.value)
                                }
                                maxLength={150}
                                placeholder="Es. Controllo periodico"
                                className={inputClass}
                            />
                        </label>

                        <label className="block">
                            <span className="mb-2 block text-sm font-semibold text-content">
                                Note organizzative
                            </span>

                            <textarea
                                value={notes}
                                onChange={(event) =>
                                    setNotes(event.target.value)
                                }
                                maxLength={5000}
                                rows={3}
                                placeholder="Aggiungi eventuali informazioni organizzative..."
                                className={`${inputClass} min-h-24 resize-y`}
                            />
                        </label>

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
                            disabled={
                                submitting
                                || dentists.length === 0
                                || !selectedPatient
                            }
                        >
                            {submitting
                                ? 'Creazione in corso...'
                                : 'Crea appuntamento'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    )
}