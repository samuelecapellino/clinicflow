import type { LucideIcon } from 'lucide-react'
import {
    Bell,
    CalendarDays,
    Check,
    CreditCard,
    MailOpen,
    Trash2,
    Users,
} from 'lucide-react'

import type { Notification } from '../types/notification'

interface NotificationCardProps {
    notification: Notification
    isProcessing: boolean
    onToggleRead: (notification: Notification) => void
    onDelete: (notification: Notification) => void
}

interface NotificationTypeConfig {
    label: string
    icon: LucideIcon
    style: string
}

const typeConfig: Record<string, NotificationTypeConfig> = {
    appointment: {
        label: 'Appuntamento',
        icon: CalendarDays,
        style: 'border-cyan-300/20 bg-cyan-400/10 text-cyan-200',
    },
    payment: {
        label: 'Pagamento',
        icon: CreditCard,
        style: 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200',
    },
    staff: {
        label: 'Personale',
        icon: Users,
        style: 'border-violet-300/20 bg-violet-400/10 text-violet-200',
    },
}

function formatNotificationDate(value: string): string {
    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return 'Data non disponibile'
    }

    return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date)
}

export function NotificationCard({
    notification,
    isProcessing,
    onToggleRead,
    onDelete,
}: NotificationCardProps) {
    const config = typeConfig[notification.type] ?? {
        label: 'Aggiornamento',
        icon: Bell,
        style: 'border-white/10 bg-white/[0.05] text-content-muted',
    }

    const TypeIcon = config.icon
    const isUnread = notification.read_at === null

    return (
        <article
            className={`
                relative overflow-hidden rounded-2xl border p-4
                transition duration-200 sm:p-5
                ${isUnread
                    ? 'border-violet-300/20 bg-violet-400/[0.055] shadow-lg shadow-violet-950/10'
                    : 'border-outline bg-white/[0.015] hover:bg-white/[0.035]'
                }
            `}
        >
            {isUnread && (
                <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-fuchsia-300 via-violet-300 to-cyan-300"
                />
            )}

            <div className="flex items-start gap-3 sm:gap-4">

                <div
                    className={`
                        flex h-11 w-11 shrink-0 items-center justify-center
                        rounded-xl border sm:h-12 sm:w-12
                        ${config.style}
                    `}
                >
                    <TypeIcon size={20} />
                </div>

                <div className="min-w-0 flex-1">

                    <div className="flex flex-wrap items-center gap-2">
                        <span
                            className={`
                                inline-flex rounded-full border px-2.5 py-1
                                text-[10px] font-semibold
                                ${config.style}
                            `}
                        >
                            {config.label}
                        </span>

                        {isUnread && (
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-violet-200">
                                <span className="h-1.5 w-1.5 rounded-full bg-violet-300" />
                                Nuova
                            </span>
                        )}
                    </div>

                    <h3
                        className={`
                            mt-2 text-sm leading-5
                            ${isUnread
                                ? 'font-bold text-content'
                                : 'font-semibold text-content'
                            }
                        `}
                    >
                        {notification.title}
                    </h3>

                    {notification.message && (
                        <p className="mt-1.5 whitespace-pre-line text-xs leading-5 text-content-muted sm:text-sm">
                            {notification.message}
                        </p>
                    )}

                    <p className="mt-3 text-[11px] text-content-subtle">
                        {formatNotificationDate(notification.created_at)}
                    </p>

                </div>

                <div className="flex shrink-0 items-center gap-1">

                    <button
                        type="button"
                        onClick={() => onToggleRead(notification)}
                        disabled={isProcessing}
                        aria-label={
                            isUnread
                                ? 'Segna come letta'
                                : 'Segna come non letta'
                        }
                        title={
                            isUnread
                                ? 'Segna come letta'
                                : 'Segna come non letta'
                        }
                        className="
                            flex h-9 w-9 items-center justify-center rounded-xl
                            text-content-muted transition
                            hover:bg-violet-400/10 hover:text-violet-200
                            disabled:cursor-not-allowed disabled:opacity-40
                        "
                    >
                        {isUnread
                            ? <Check size={17} />
                            : <MailOpen size={17} />}
                    </button>

                    <button
                        type="button"
                        onClick={() => onDelete(notification)}
                        disabled={isProcessing}
                        aria-label="Elimina notifica"
                        title="Elimina notifica"
                        className="
                            flex h-9 w-9 items-center justify-center rounded-xl
                            text-content-muted transition
                            hover:bg-rose-400/10 hover:text-rose-300
                            disabled:cursor-not-allowed disabled:opacity-40
                        "
                    >
                        <Trash2 size={16} />
                    </button>

                </div>

            </div>
        </article>
    )
}