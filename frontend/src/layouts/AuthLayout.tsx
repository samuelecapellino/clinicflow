import { Activity, ShieldCheck } from 'lucide-react'
import { Link, Outlet } from 'react-router'

import { Badge } from '../components/ui'

export function AuthLayout() {
    return (
        <div className="relative flex min-h-screen flex-col overflow-hidden">

            {/* Ambient gradient background */}
            <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 overflow-hidden"
            >
                <div className="absolute -left-40 -top-40 h-[580px] w-[580px] rounded-full bg-fuchsia-400/25 blur-[145px]" />

                <div className="absolute -right-40 top-0 h-[600px] w-[600px] rounded-full bg-cyan-400/20 blur-[150px]" />

                <div className="absolute bottom-[-220px] left-1/3 h-[600px] w-[600px] rounded-full bg-violet-400/25 blur-[150px]" />

                <div className="absolute right-1/4 top-1/3 h-[350px] w-[350px] rounded-full bg-blue-400/15 blur-[130px]" />
            </div>

            {/* Header */}
            <header className="relative z-10 mx-auto flex w-full max-w-[1440px] items-center justify-between px-5 py-5 sm:px-8 lg:px-12">

                <Link
                    to="/login"
                    className="flex items-center gap-3"
                >
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/30 bg-gradient-to-br from-fuchsia-200 via-violet-200 to-cyan-200 text-[#29244f] shadow-lg shadow-violet-500/20">
                        <Activity size={23} strokeWidth={2.2} />
                    </div>

                    <span className="text-xl font-bold tracking-tight text-white">
                        Clinic<span className="gradient-text">Flow</span>
                    </span>
                </Link>

                <Badge
                    variant="primary"
                    className="hidden border-white/25 bg-white/10 text-violet-100 sm:inline-flex"
                >
                    Dental Practice Management
                </Badge>

            </header>

            {/* Main */}
            <main className="relative z-10 flex flex-1 items-center px-4 py-8 sm:px-8 sm:py-12">

                <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(380px,460px)]">

                    {/* Brand presentation */}
                    <section className="hidden max-w-xl lg:block">

                        <Badge
                            variant="info"
                            className="border-cyan-200/30 bg-cyan-200/10 text-cyan-100"
                        >
                            <ShieldCheck size={13} className="mr-1" />
                            ClinicFlow Platform
                        </Badge>

                        <h1 className="mt-7 text-5xl font-bold leading-tight tracking-tight xl:text-6xl">
                            La gestione dello studio,
                            <span className="gradient-text block">
                                in un unico spazio.
                            </span>
                        </h1>

                        <p className="mt-6 max-w-lg text-base leading-8 text-content-muted">
                            Organizza le attività quotidiane, gli appuntamenti
                            e le informazioni amministrative del tuo studio
                            attraverso un'unica piattaforma.
                        </p>

                        <div className="mt-10 grid grid-cols-2 gap-3">

                            <div className="glass-panel-violet rounded-card p-5">
                                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-fuchsia-200/25 bg-fuchsia-200/15 text-fuchsia-100">
                                    <Activity size={21} />
                                </div>

                                <p className="font-semibold">
                                    Gestione integrata
                                </p>

                                <p className="mt-1 text-xs leading-5 text-content-muted">
                                    Le attività dello studio in un unico ambiente.
                                </p>
                            </div>

                            <div className="glass-panel-cyan rounded-card p-5">
                                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-200/25 bg-cyan-200/15 text-cyan-100">
                                    <ShieldCheck size={21} />
                                </div>

                                <p className="font-semibold">
                                    Accessi controllati
                                </p>

                                <p className="mt-1 text-xs leading-5 text-content-muted">
                                    Ruoli e autorizzazioni per gli utenti.
                                </p>
                            </div>

                        </div>
                    </section>

                    {/* Authentication pages */}
                    <div className="w-full justify-self-center">
                        <Outlet />
                    </div>

                </div>

            </main>

            {/* Footer */}
            <footer className="relative z-10 px-5 py-5 text-center text-xs text-content-subtle">
                © {new Date().getFullYear()} ClinicFlow. Project portfolio.
            </footer>

        </div>
    )
}
