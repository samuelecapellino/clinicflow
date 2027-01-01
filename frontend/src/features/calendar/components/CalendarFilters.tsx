import type {
    AppointmentStatus,
    CalendarDentist,
    CalendarRoom,
} from '../types/calendar'

export interface CalendarFilterValues {
    dentist_id: number | null
    room_id: number | null
    treatment_id: number | null
    status: AppointmentStatus | null
}

interface TreatmentOption {
    id: number
    name: string
}

interface CalendarFiltersProps {
    dentists: CalendarDentist[]
    rooms: CalendarRoom[]
    treatments: TreatmentOption[]
    values: CalendarFilterValues
    onChange: (values: CalendarFilterValues) => void
}

const statusOptions: {
    value: AppointmentStatus
    label: string
}[] = [
        { value: 'scheduled', label: 'Programmato' },
        { value: 'confirmed', label: 'Confermato' },
        { value: 'checked_in', label: 'In attesa' },
        { value: 'in_progress', label: 'In corso' },
        { value: 'completed', label: 'Completato' },
        { value: 'cancelled', label: 'Cancellato' },
        { value: 'no_show', label: 'Non presentato' },
    ]

const selectClassName = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm outline-none
`

export function CalendarFilters({
    dentists,
    rooms,
    treatments,
    values,
    onChange,
}: CalendarFiltersProps) {
    return (
        <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 className="text-sm font-semibold text-content">
                        Filtri calendario
                    </h3>

                    <p className="mt-1 text-xs text-content-subtle">
                        Restringi gli appuntamenti in base alle risorse e allo stato.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() =>
                        onChange({
                            dentist_id: null,
                            room_id: null,
                            treatment_id: null,
                            status: null,
                        })
                    }
                    className="text-xs font-semibold text-violet-200 transition hover:text-cyan-200"
                >
                    Azzera filtri
                </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <label className="min-w-0">
                    <span className="mb-1.5 block text-xs font-medium text-content-muted">
                        Professionista
                    </span>

                    <select
                        className={selectClassName}
                        value={values.dentist_id ?? ''}
                        onChange={(event) =>
                            onChange({
                                ...values,
                                dentist_id: event.target.value
                                    ? Number(event.target.value)
                                    : null,
                            })
                        }
                    >
                        <option value="">Tutti i professionisti</option>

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

                <label className="min-w-0">
                    <span className="mb-1.5 block text-xs font-medium text-content-muted">
                        Sala
                    </span>

                    <select
                        className={selectClassName}
                        value={values.room_id ?? ''}
                        onChange={(event) =>
                            onChange({
                                ...values,
                                room_id: event.target.value
                                    ? Number(event.target.value)
                                    : null,
                            })
                        }
                    >
                        <option value="">Tutte le sale</option>

                        {rooms.map((room) => (
                            <option key={room.id} value={room.id}>
                                {room.name}
                            </option>
                        ))}
                    </select>
                </label>

                <label className="min-w-0">
                    <span className="mb-1.5 block text-xs font-medium text-content-muted">
                        Trattamento
                    </span>

                    <select
                        className={selectClassName}
                        value={values.treatment_id ?? ''}
                        onChange={(event) =>
                            onChange({
                                ...values,
                                treatment_id: event.target.value
                                    ? Number(event.target.value)
                                    : null,
                            })
                        }
                    >
                        <option value="">Tutti i trattamenti</option>

                        {treatments.map((treatment) => (
                            <option
                                key={treatment.id}
                                value={treatment.id}
                            >
                                {treatment.name}
                            </option>
                        ))}
                    </select>
                </label>

                <label className="min-w-0">
                    <span className="mb-1.5 block text-xs font-medium text-content-muted">
                        Stato appuntamento
                    </span>

                    <select
                        className={selectClassName}
                        value={values.status ?? ''}
                        onChange={(event) =>
                            onChange({
                                ...values,
                                status: event.target.value
                                    ? event.target.value as AppointmentStatus
                                    : null,
                            })
                        }
                    >
                        <option value="">Tutti gli stati</option>

                        {statusOptions.map((status) => (
                            <option
                                key={status.value}
                                value={status.value}
                            >
                                {status.label}
                            </option>
                        ))}
                    </select>
                </label>
            </div>
        </div>
    )
}
