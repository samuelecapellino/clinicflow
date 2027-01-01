import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

type BadgeVariant =
    | 'neutral'
    | 'primary'
    | 'success'
    | 'warning'
    | 'danger'
    | 'info'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
    variant?: BadgeVariant
}

const variants: Record<BadgeVariant, string> = {
    neutral:
        'border-white/20 bg-white/10 text-slate-100',

    primary:
        'border-violet-200/30 bg-violet-300/15 text-violet-100',

    success:
        'border-emerald-200/30 bg-emerald-300/15 text-emerald-100',

    warning:
        'border-amber-200/30 bg-amber-300/15 text-amber-100',

    danger:
        'border-rose-200/30 bg-rose-300/15 text-rose-100',

    info:
        'border-cyan-200/30 bg-cyan-300/15 text-cyan-100',
}

export function Badge({
    variant = 'neutral',
    className,
    ...props
}: BadgeProps) {
    return (
        <span
            className={cn(
                'inline-flex items-center whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium backdrop-blur-md',
                variants[variant],
                className,
            )}
            {...props}
        />
    )
}
