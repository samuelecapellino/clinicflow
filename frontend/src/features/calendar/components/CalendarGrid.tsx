
import type {
    CalendarAppointment,
    CalendarView,
} from '../types/calendar'

import { Card } from '../../../components/ui/card'
import { AppointmentCard } from './AppointmentCard'

import {
    formatDateKey,
    getDateKey,
    getDateKeyFromIso,
    getDateKeysInRange,
} from '../utils/calendarDate'

interface CalendarGridProps {
    view: CalendarView
    anchorDate: string
    from: string
    to: string
    appointments: CalendarAppointment[]
    timezone: string
    onAppointmentSelect: (appointment: CalendarAppointment) => void
}

const weekdayLabels = [
    'Lunedì',
    'Martedì',
    'Mercoledì',
    'Giovedì',
    'Venerdì',
    'Sabato',
    'Domenica',
]

function EmptyDay() {
    return (
        <div className="flex min-h-24 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 px-2 py-5 text-center">
            <p className="text-xs text-content-subtle">
                Nessun appuntamento
            </p>
        </div>
    )
}

export function CalendarGrid({
    view,
    anchorDate,
    from,
    to,
    appointments,
    timezone,
    onAppointmentSelect,
}: CalendarGridProps) {
    const dates = getDateKeysInRange(from, to)

    const appointmentsByDate = new Map<
        string,
        CalendarAppointment[]
    >()

    for (const appointment of appointments) {
        if (!appointment.start_at) {
            continue
        }

        const key = getDateKeyFromIso(
            appointment.start_at,
            timezone,
        )

        const existing = appointmentsByDate.get(key) ?? []

        existing.push(appointment)
        appointmentsByDate.set(key, existing)
    }

    for (const dayAppointments of appointmentsByDate.values()) {
        dayAppointments.sort((a, b) => {
            return new Date(a.start_at ?? '').getTime()
                - new Date(b.start_at ?? '').getTime()
        })
    }

    // MONTH VIEW
    if (view === 'month') {
        return (
            <Card className="overflow-hidden p-3 sm:p-4">
                <div className="mb-2 grid grid-cols-7 gap-2">
                    {weekdayLabels.map((weekday) => (
                        <div
                            key={weekday}
                            className="px-1 py-2 text-center text-[10px] font-bold uppercase tracking-wide text-content-subtle sm:text-xs"
                        >
                            <span className="hidden sm:inline">
                                {weekday}
                            </span>

                            <span className="sm:hidden">
                                {weekday.slice(0, 3)}
                            </span>
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-7 gap-2">
                    {dates.map((date) => {
                        const dayAppointments =
                            appointmentsByDate.get(date) ?? []

                        const belongsToMonth =
                            date.slice(0, 7) === anchorDate.slice(0, 7)

                        const today =
                            date === getDateKey(
                                new Date(),
                                timezone,
                            )

                        return (
                            <div
                                key={date}
                                className={`
                                    min-h-28 min-w-0 overflow-hidden rounded-xl
                                    border p-1.5 sm:min-h-36 sm:p-2
                                    ${belongsToMonth
                                        ? 'border-white/10 bg-white/[0.045]'
                                        : 'border-white/[0.05] bg-black/[0.08] opacity-50'
                                    }
                                    ${today
                                        ? 'ring-1 ring-violet-300/60'
                                        : ''
                                    }
                                `}
                            >
                                <div className="mb-2 flex items-center justify-between">
                                    <span
                                        className={`
                                            flex h-6 w-6 items-center justify-center rounded-lg
                                            text-[11px] font-bold
                                            ${today
                                                ? 'bg-gradient-to-br from-violet-300 to-cyan-200 text-[#182044]'
                                                : 'text-content-muted'
                                            }
                                        `}
                                    >
                                        {Number(date.slice(8, 10))}
                                    </span>

                                    {dayAppointments.length > 0 && (
                                        <span className="text-[9px] text-content-subtle">
                                            {dayAppointments.length}
                                        </span>
                                    )}
                                </div>

                                <div className="space-y-1">
                                    {dayAppointments
                                        .slice(0, 3)
                                        .map((appointment) => (
                                            <button
                                                key={appointment.id}
                                                type="button"
                                                title={`${appointment.title} · ${appointment.patient.name}`}
                                                onClick={() =>
                                                    onAppointmentSelect(appointment)
                                                }
                                                className="block w-full overflow-hidden rounded-md border-l-2 bg-white/[0.07] px-1.5 py-1 text-left transition hover:bg-white/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/70"
                                                style={{
                                                    borderLeftColor:
                                                        appointment.dentist.calendar_color || '#a78bfa',
                                                }}
                                            >
                                                <p className="truncate text-[9px] font-semibold text-cyan-100 sm:text-[10px]">
                                                    {appointment.start_at
                                                        ? new Intl.DateTimeFormat('it-IT', {
                                                            hour: '2-digit',
                                                            minute: '2-digit',
                                                            timeZone: timezone,
                                                        }).format(new Date(appointment.start_at))
                                                        : '--:--'}
                                                </p>

                                                <p className="truncate text-[9px] text-content-muted sm:text-[10px]">
                                                    {appointment.patient.name}
                                                </p>
                                            </button>
                                        ))}

                                    {dayAppointments.length > 3 && (
                                        <p className="px-1 text-[9px] font-semibold text-violet-200">
                                            +{dayAppointments.length - 3} altri
                                        </p>
                                    )}
                                </div>
                            </div>
                        )
                    })}
                </div>
            </Card>
        )
    }

    // DAY / WEEK VIEW
    return (
        <div className="overflow-x-auto pb-2">
            <div
                className={
                    view === 'day'
                        ? 'min-w-0'
                        : 'grid min-w-[1120px] grid-cols-7 gap-3'
                }
            >
                {dates.map((date) => {
                    const dayAppointments =
                        appointmentsByDate.get(date) ?? []

                    const today =
                        date === getDateKey(new Date(), timezone)

                    return (
                        <Card
                            key={date}
                            className="min-w-0 p-3 sm:p-4"
                        >
                            <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                                <div>
                                    <p className="text-xs font-medium capitalize text-content-subtle">
                                        {formatDateKey(date, {
                                            weekday: 'long',
                                        })}
                                    </p>

                                    <p className="mt-1 text-lg font-bold text-content">
                                        {Number(date.slice(8, 10))}

                                        <span className="ml-2 text-xs font-medium text-content-subtle">
                                            {formatDateKey(date, {
                                                month: 'short',
                                            })}
                                        </span>
                                    </p>
                                </div>

                                {today && (
                                    <span className="rounded-full bg-violet-300/15 px-2.5 py-1 text-[10px] font-semibold text-violet-200">
                                        Oggi
                                    </span>
                                )}
                            </div>

                            <div className="mb-3 flex items-center justify-between">
                                <span className="text-[11px] font-semibold uppercase tracking-wide text-content-subtle">
                                    Appuntamenti
                                </span>

                                <span className="rounded-full border border-white/10 bg-white/[0.06] px-2 py-1 text-[10px] font-semibold tabular-nums text-content-muted">
                                    {dayAppointments.length}
                                </span>
                            </div>

                            <div className="space-y-2">
                                {dayAppointments.length === 0 ? (
                                    <EmptyDay />
                                ) : (
                                    dayAppointments.map((appointment) => (
                                        <AppointmentCard
                                            key={appointment.id}
                                            appointment={appointment}
                                            timezone={timezone}
                                            onSelect={onAppointmentSelect}
                                        />
                                    ))
                                )}
                            </div>
                        </Card>
                    )
                })}
            </div>
        </div>
    )
}
