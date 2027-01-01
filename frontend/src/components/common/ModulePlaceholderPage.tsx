import { Construction } from 'lucide-react'
import type { ReactNode } from 'react'

interface ModulePlaceholderPageProps {
    title: string
    description: string
    children?: ReactNode
}

export function ModulePlaceholderPage({
    title,
    description,
    children,
}: ModulePlaceholderPageProps) {
    return (
        <section className="space-y-6">

            <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-400">
                    ClinicFlow / Modulo
                </p>

                <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                    {title}
                </h1>

                <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
                    {description}
                </p>
            </div>

            <div className="glass-panel rounded-card p-6 sm:p-8">

                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                    <Construction size={23} />
                </div>

                <h2 className="mt-5 text-lg font-semibold">
                    Modulo in sviluppo
                </h2>

                <p className="mt-2 max-w-xl text-sm leading-7 text-content-muted">
                    Questa sezione verrà implementata seguendo
                    l'architettura, le funzionalità e i requisiti
                    del progetto ClinicFlow.
                </p>

                {children}

            </div>

        </section>
    )
}
