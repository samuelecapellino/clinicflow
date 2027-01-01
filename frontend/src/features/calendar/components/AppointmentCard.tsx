import type { CalendarAppointment } from '../types/calendar'
import { formatTime } from '../utils/calendarDate'

interface AppointmentCardProps {
    appointment: CalendarAppointment
    timezone: string
    compact?: boolean
    onSelect: (appointment: CalendarAppointment) => void
}

const statusLabels: Record<string, string> = {
    scheduled: 'Programmato',
    confirmed: 'Confermato',
    checked_in: 'In attesa',
    in_progress: 'In corso',
    completed: 'Completato',
    cancelled: 'Cancellato',
    no_show: 'Non presentato',
}

const statusStyles: Record<string, string> = {
    scheduled: 'bg-blue-400/15 text-blue-200',
    confirmed: 'bg-cyan-400/15 text-cyan-200',
    checked_in: 'bg-amber-400/15 text-amber-200',
    in_progress: 'bg-violet-400/15 text-violet-200',
    completed: 'bg-emerald-400/15 text-emerald-200',
    cancelled: 'bg-rose-400/15 text-rose-200',
    no_show: 'bg-orange-400/15 text-orange-200',
}

export function AppointmentCard({
    appointment,
    timezone,
    compact = false,
    onSelect,
}: AppointmentCardProps) {
    const color = appointment.dentist.calendar_color || '#a78bfa'

    const timeLabel = `${formatTime(
        appointment.start_at,
        timezone,
    )} – ${formatTime(
        appointment.end_at,
        timezone,
    )}`

    return (
        <article
            role="button"
            tabIndex={0}
            onClick={() => onSelect(appointment)}
            onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onSelect(appointment)
                }
            }}
            aria-label={`Apri appuntamento: ${appointment.patient.name}`}
            className="min-w-0 cursor-pointer rounded-xl border border-white/10 bg-white/[0.055] p-3 transition-colors hover:border-violet-300/40 hover:bg-white/[0.09] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/70"
            style={{
                borderLeftWidth: '3px',
                borderLeftColor: color,
            }}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold tabular-nums text-cyan-100">
                    {timeLabel}
                </span>

                <span
                    className={`
                        rounded-full px-2 py-1 text-[10px] font-semibold
                        ${statusStyles[appointment.status] ?? 'bg-white/10 text-content-muted'}
                    `}
                >
                    {statusLabels[appointment.status] ?? appointment.status}
                </span>
            </div>

            <h4 className="mt-2 truncate text-sm font-semibold text-content">
                {appointment.title}
            </h4>

            <p className="mt-1 truncate text-xs text-content-muted">
                {appointment.patient.name || 'Paziente non disponibile'}
            </p>

            {!compact && (
                <div className="mt-3 space-y-1 border-t border-white/10 pt-2">
                    <p className="truncate text-[11px] text-content-subtle">
                        <span className="font-semibold text-content-muted">
                            Professionista:
                        </span>{' '}
                        {appointment.dentist.name || 'Non assegnato'}
                    </p>

                    <p className="truncate text-[11px] text-content-subtle">
                        <span className="font-semibold text-content-muted">
                            Sala:
                        </span>{' '}
                        {appointment.room?.name || 'Non assegnata'}
                    </p>

                    {appointment.treatments.length > 0 && (
                        <p className="truncate text-[11px] text-content-subtle">
                            {appointment.treatments
                                .map((treatment) => treatment.name)
                                .filter(Boolean)
                                .join(', ')}
                        </p>
                    )}
                </div>
            )}
        </article>
    )
}
