import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant
    size?: ButtonSize
    fullWidth?: boolean
}

const variants: Record<ButtonVariant, string> = {
    primary:
        'bg-gradient-to-r from-[#c6a9ff] via-[#a5baff] to-[#7ce2ef] text-[#182044] shadow-lg shadow-violet-500/20 hover:brightness-110 hover:shadow-violet-400/30 active:scale-[0.98]',

    secondary:
        'border border-white/25 bg-white/10 text-white backdrop-blur-xl hover:bg-white/20',

    ghost:
        'border border-white/15 bg-white/[0.055] text-content-muted hover:border-white/25 hover:bg-white/10 hover:text-white',

    danger:
        'border border-rose-300/25 bg-rose-400/10 text-rose-200 hover:bg-rose-400/20',
}

const sizes: Record<ButtonSize, string> = {
    sm: 'min-h-9 px-4 text-xs',
    md: 'min-h-11 px-5 text-sm',
    lg: 'min-h-12 px-7 text-sm',
}

export function Button({
    variant = 'primary',
    size = 'md',
    fullWidth = false,
    className,
    children,
    type = 'button',
    ...props
}: ButtonProps) {
    return (
        <button
            type={type}
            className={cn(
                'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-200 disabled:pointer-events-none disabled:opacity-50',
                variants[variant],
                sizes[size],
                fullWidth && 'w-full',
                className,
            )}
            {...props}
        >
            {children}
        </button>
    )
}
