import {
    Activity,
    Bell,
    CalendarClock,
    CheckCircle2,
    Clock3,
    Info,
} from 'lucide-react'

import type {
    DashboardNotification,
    RecentActivity,
    UpcomingAppointment,
} from '../types/dashboard'


function formatTime(value: string | null): string {
    if (!value) {
        return '--:--'
    }

    return new Intl.DateTimeFormat('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
    }).format(new Date(value))
}

function formatDateTime(value: string | null): string {
    if (!value) {
        return 'Data non disponibile'
    }

    return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
    }).format(new Date(value))
}

function readableEvent(value: string): string {
    const text = value
        .replace(/[._-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()

    return text.charAt(0).toUpperCase() + text.slice(1)
}

function EmptyState({ message }: { message: string }) {
    return (
        <div className="flex min-h-32 flex-col items-center justify-center text-center">
            <Activity size={23} className="text-content-subtle" />

            <p className="mt-3 text-xs text-content-muted">
                {message}
            </p>
        </div>
    )
}

function SectionHeading({
    title,
    subtitle,
    icon: Icon,
    count,
}: {
    title: string
    subtitle: string
    icon: typeof Activity
    count?: number
}) {
    return (
        <div className="mb-5 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white">
                    <Icon size={18} />
                </div>

                <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold">
                        {title}
                    </h3>

                    <p className="mt-1 text-[11px] text-content-muted">
                        {subtitle}
                    </p>
                </div>
            </div>

            {count !== undefined && count > 0 && (
                <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border border-pink-200/25 bg-pink-200/15 px-2 text-[10px] font-semibold text-pink-100">
                    {count}
                </span>
            )}
        </div>
    )
}

export function UpcomingAppointments({
    appointments,
}: {
    appointments: UpcomingAppointment[]
}) {
    return (
        <section className="glass-panel-violet min-w-0 rounded-card p-5 sm:p-6">

            <SectionHeading
                title="Prossimi appuntamenti"
                subtitle="I prossimi appuntamenti programmati"
                icon={CalendarClock}
            />

            {appointments.length === 0 ? (
                <EmptyState message="Non ci sono prossimi appuntamenti." />
            ) : (
                <div className="space-y-3">
                    {appointments.map((appointment) => (
                        <article
                            key={appointment.id}
                            className="flex min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.055] p-3 transition hover:bg-white/10"
                        >
                            <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl border border-violet-200/20 bg-violet-200/10">
                                <span className="text-sm font-bold text-violet-100">
                                    {formatTime(appointment.start_at)}
                                </span>

                                <Clock3 size={11} className="mt-0.5 text-violet-200/70" />
                            </div>

                            <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold text-content">
                                    {appointment.patient || 'Paziente'}
                                </p>

                                <p className="mt-1 truncate text-[11px] text-content-muted">
                                    {appointment.title || 'Appuntamento'}
                                </p>

                                <p className="mt-1 truncate text-[10px] text-content-subtle">
                                    {appointment.dentist || 'Professionista non assegnato'}
                                </p>
                            </div>

                            <span
                                className="hidden shrink-0 rounded-full border border-cyan-200/20 bg-cyan-200/10 px-2 py-1 text-[10px] text-cyan-100 sm:block"
                                title={appointment.status}
                            >
                                {appointment.status.replace('_', ' ')}
                            </span>
                        </article>
                    ))}
                </div>
            )}

        </section>
    )
}

export function RecentActivityList({
    activities,
}: {
    activities: RecentActivity[]
}) {
    return (
        <section className="glass-panel-cyan min-w-0 rounded-card p-5 sm:p-6">

            <SectionHeading
                title="Attività recenti"
                subtitle="Ultime operazioni registrate"
                icon={Activity}
            />

            {activities.length === 0 ? (
                <EmptyState message="Non sono ancora presenti attività registrate." />
            ) : (
                <div className="space-y-4">
                    {activities.map((item) => (
                        <article
                            key={item.id}
                            className="flex items-start gap-3"
                        >
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-200/20 bg-cyan-200/10 text-cyan-100">
                                <CheckCircle2 size={16} />
                            </div>

                            <div className="min-w-0 flex-1">
                                <p className="break-words text-xs font-semibold text-content">
                                    {readableEvent(item.event)}
                                </p>

                                <p className="mt-1 text-[11px] text-content-muted">
                                    {item.user}
                                </p>

                                <p className="mt-1 text-[10px] text-content-subtle">
                                    {formatDateTime(item.created_at)}
                                </p>
                            </div>
                        </article>
                    ))}
                </div>
            )}

        </section>
    )
}

export function DashboardNotifications({
    notifications,
    unreadNotifications,
}: {
    notifications: DashboardNotification[]
    unreadNotifications: number
}) {
    return (
        <section className="glass-panel-pink min-w-0 rounded-card p-5 sm:p-6">

            <SectionHeading
                title="Notifiche e avvisi"
                subtitle="Aggiornamenti dello studio"
                icon={Bell}
                count={unreadNotifications}
            />

            {notifications.length === 0 ? (
                <EmptyState message="Non ci sono notifiche da mostrare." />
            ) : (
                <div className="space-y-3">
                    {notifications.map((notification) => (
                        <article
                            key={notification.id}
                            className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.055] p-3"
                        >
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-pink-200/20 bg-pink-200/10 text-pink-100">
                                {notification.read_at
                                    ? <Info size={16} />
                                    : <Bell size={16} />}
                            </div>

                            <div className="min-w-0 flex-1">
                                <p className="break-words text-xs font-semibold text-content">
                                    {notification.title}
                                </p>

                                {notification.message && (
                                    <p className="mt-1 break-words text-[11px] leading-5 text-content-muted">
                                        {notification.message}
                                    </p>
                                )}

                                <p className="mt-2 text-[10px] text-content-subtle">
                                    {formatDateTime(notification.created_at)}
                                </p>
                            </div>
                        </article>
                    ))}
                </div>
            )}

        </section>
    )
}
