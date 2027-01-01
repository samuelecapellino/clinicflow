import type { LucideIcon } from 'lucide-react'

interface DashboardStatCardProps {
    title: string
    value: string
    description: string
    icon: LucideIcon
    tone: 'violet' | 'pink' | 'cyan' | 'blue' | 'purple'
    footer?: string
}

const toneClasses = {
    violet: {
        card: 'glass-panel-violet',
        icon: 'border-fuchsia-200/25 bg-fuchsia-200/15 text-fuchsia-100',
        value: 'text-fuchsia-100',
    },
    pink: {
        card: 'glass-panel-pink',
        icon: 'border-pink-200/25 bg-pink-200/15 text-pink-100',
        value: 'text-pink-100',
    },
    cyan: {
        card: 'glass-panel-cyan',
        icon: 'border-cyan-200/25 bg-cyan-200/15 text-cyan-100',
        value: 'text-cyan-100',
    },
    blue: {
        card: 'glass-panel',
        icon: 'border-blue-200/25 bg-blue-200/15 text-blue-100',
        value: 'text-blue-100',
    },
    purple: {
        card: 'glass-panel-violet',
        icon: 'border-violet-200/25 bg-violet-200/15 text-violet-100',
        value: 'text-violet-100',
    },
}

export function DashboardStatCard({
    title,
    value,
    description,
    icon: Icon,
    tone,
    footer,
}: DashboardStatCardProps) {
    const styles = toneClasses[tone]

    return (
        <article className={`${styles.card} min-w-0 rounded-card p-5`}>
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-content-muted">
                        {title}
                    </p>

                    <p className={`mt-3 break-words text-2xl font-bold tracking-tight sm:text-3xl ${styles.value}`}>
                        {value}
                    </p>
                </div>

                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${styles.icon}`}>
                    <Icon size={21} strokeWidth={1.9} />
                </div>
            </div>

            <p className="mt-4 text-xs leading-5 text-content-muted">
                {description}
            </p>

            {footer && (
                <div className="mt-3 border-t border-white/10 pt-3">
                    <p className="text-[11px] leading-5 text-content-subtle">
                        {footer}
                    </p>
                </div>
            )}
        </article>
    )
}
