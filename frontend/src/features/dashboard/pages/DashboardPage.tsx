import { useEffect, useState } from 'react'
import axios from 'axios'

import {
    Activity,
    CalendarDays,
    CreditCard,
    Euro,
    RefreshCw,
    SlidersHorizontal,
    Users,
    Wallet,
} from 'lucide-react'

import { useAuth } from '../../../app/providers/AuthProvider'

import { DashboardStatCard } from '../components/DashboardStatCard'
import { DashboardCharts } from '../components/DashboardCharts'

import {
    DashboardNotifications,
    RecentActivityList,
    UpcomingAppointments,
} from '../components/DashboardActivity'

import { getDashboard } from '../services/dashboardService'

import type {
    DashboardPeriod,
    DashboardResponse,
} from '../types/dashboard'

const periodLabels: Record<DashboardPeriod, string> = {
    '7d': 'Ultimi 7 giorni',
    '30d': 'Ultimi 30 giorni',
    '90d': 'Ultimi 90 giorni',
    '12m': 'Ultimi 12 mesi',
}

function formatCurrency(
    value: number,
    currency: string,
): string {
    return new Intl.NumberFormat('it-IT', {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value)
}

function formatDateRange(
    from: string,
    to: string,
): string {
    const start = new Date(`${from}T12:00:00`)
    const end = new Date(`${to}T12:00:00`)

    const formatter = new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    })

    return `${formatter.format(start)} – ${formatter.format(end)}`
}

interface ApiErrorResponse {
    message?: string
}

export function DashboardPage() {
    const { user } = useAuth()

    const [dashboard, setDashboard] =
        useState<DashboardResponse | null>(null)

    const [period, setPeriod] =
        useState<DashboardPeriod>('30d')

    const [selectedDentist, setSelectedDentist] =
        useState('all')

    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState('')
    const [refreshKey, setRefreshKey] = useState(0)

    useEffect(() => {
        let active = true

        async function loadDashboard() {
            setIsLoading(true)
            setError('')

            try {
                const response = await getDashboard({
                    period,
                    dentist_id: selectedDentist === 'all'
                        ? undefined
                        : Number(selectedDentist),
                })

                if (active) {
                    setDashboard(response)
                }
            } catch (requestError: unknown) {
                if (!active) {
                    return
                }

                if (axios.isAxiosError<ApiErrorResponse>(requestError)) {
                    const status = requestError.response?.status
                    const serverMessage = requestError.response?.data?.message

                    if (status === 401) {
                        setError(
                            'La sessione non è più attiva. Effettua nuovamente l’accesso.',
                        )
                    } else if (status === 403) {
                        setError(
                            serverMessage
                            ?? 'Non hai uno studio attivo associato al tuo account.',
                        )
                    } else if (status === 409) {
                        setError(
                            serverMessage
                            ?? 'È necessario selezionare uno studio attivo.',
                        )
                    } else {
                        setError(
                            serverMessage
                            ?? 'Non è stato possibile caricare i dati della dashboard.',
                        )
                    }
                } else {
                    setError(
                        'Si è verificato un problema durante il caricamento della dashboard.',
                    )
                }
            } finally {
                if (active) {
                    setIsLoading(false)
                }
            }
        }

        void loadDashboard()

        return () => {
            active = false
        }
    }, [period, selectedDentist, refreshKey])

    if (isLoading && !dashboard) {
        return (
            <section className="flex min-h-[55vh] flex-col items-center justify-center text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-200/25 bg-violet-200/10 text-violet-100">
                    <RefreshCw size={24} className="animate-spin" />
                </div>

                <h2 className="mt-5 text-lg font-semibold">
                    Preparazione della dashboard
                </h2>

                <p className="mt-2 text-sm text-content-muted">
                    Stiamo recuperando i dati del tuo studio.
                </p>
            </section>
        )
    }

    if (!dashboard) {
        return (
            <section className="glass-panel-pink rounded-card p-6 sm:p-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-rose-200/25 bg-rose-200/10 text-rose-100">
                    <Activity size={22} />
                </div>

                <h1 className="mt-5 text-xl font-bold">
                    Dashboard non disponibile
                </h1>

                <p className="mt-2 max-w-xl text-sm leading-6 text-content-muted">
                    {error || 'Non siamo riusciti a caricare i dati dello studio.'}
                </p>

                <button
                    type="button"
                    onClick={() => setRefreshKey((key) => key + 1)}
                    className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 text-sm font-semibold transition hover:bg-white/15"
                >
                    <RefreshCw size={16} />
                    Riprova
                </button>
            </section>
        )
    }

    const currency = dashboard.tenant.currency

    return (
        <div className="space-y-7" aria-busy={isLoading}>

            {/* Page introduction */}
            <section className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">

                <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-200">
                        Panoramica dello studio
                    </p>

                    <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                        Bentornato, {user?.name.split(' ')[0]}!
                    </h1>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
                        Ecco una panoramica delle attività e degli indicatori
                        del tuo studio dentistico.
                    </p>

                    <p className="mt-2 text-[11px] text-content-subtle">
                        {dashboard.tenant.name}
                    </p>
                </div>

                {/* Filters */}
                <div className="glass-panel flex flex-col gap-3 rounded-2xl p-3 sm:flex-row sm:items-end xl:w-[550px] xl:shrink-0">

                    <div className="min-w-0 flex-1 xl:w-[190px] xl:flex-none">
                        <label
                            htmlFor="dashboard-period"
                            className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-content-muted"
                        >
                            <SlidersHorizontal size={12} />
                            Periodo
                        </label>

                        <select
                            id="dashboard-period"
                            value={period}
                            onChange={(event) =>
                                setPeriod(event.target.value as DashboardPeriod)
                            }
                            className="glass-control min-h-10 w-full rounded-xl px-3 text-xs"
                        >
                            {Object.entries(periodLabels).map(([value, label]) => (
                                <option key={value} value={value}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="min-w-0 flex-1 xl:w-[210px] xl:flex-none">
                        <label
                            htmlFor="dashboard-dentist"
                            className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-content-muted"
                        >
                            Professionista
                        </label>

                        <select
                            id="dashboard-dentist"
                            value={selectedDentist}
                            onChange={(event) =>
                                setSelectedDentist(event.target.value)
                            }
                            className="glass-control min-h-10 w-full rounded-xl px-3 text-xs"
                        >
                            <option value="all">
                                Tutti i professionisti
                            </option>

                            {dashboard.dentists.map((dentist) => (
                                <option
                                    key={dentist.id}
                                    value={dentist.id}
                                >
                                    {dentist.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <button
                        type="button"
                        onClick={() => setRefreshKey((key) => key + 1)}
                        disabled={isLoading}
                        aria-label="Aggiorna dashboard"
                        title="Aggiorna dati"
                        className="flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/15 disabled:opacity-50 sm:w-auto"
                    >
                        <RefreshCw
                            size={15}
                            className={isLoading ? 'animate-spin' : ''}
                        />
                        <span className="sm:hidden">Aggiorna</span>
                    </button>

                </div>

            </section>

            {/* Error while refreshing */}
            {error && (
                <div
                    role="alert"
                    className="rounded-xl border border-rose-200/25 bg-rose-300/10 px-4 py-3 text-xs text-rose-100"
                >
                    {error}
                </div>
            )}

            {/* Statistics */}
            <section>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-content">
                        Indicatori principali
                    </h2>

                    <p className="text-[10px] text-content-subtle">
                        Periodo: {formatDateRange(
                            dashboard.filters.from,
                            dashboard.filters.to,
                        )}
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">

                    <DashboardStatCard
                        title="Appuntamenti oggi"
                        value={String(dashboard.appointments_today.total)}
                        description={`${dashboard.appointments_today.waiting} in attesa`}
                        footer={`${dashboard.appointments_today.completed} completati · ${dashboard.appointments_today.cancelled} cancellati`}
                        icon={CalendarDays}
                        tone="violet"
                    />

                    <DashboardStatCard
                        title="Pazienti"
                        value={dashboard.patients.total.toLocaleString('it-IT')}
                        description="Pazienti registrati nello studio"
                        footer={`+${dashboard.patients.new_in_period} nuovi nel periodo`}
                        icon={Users}
                        tone="cyan"
                    />

                    <DashboardStatCard
                        title="Fatturato"
                        value={formatCurrency(
                            dashboard.finances.revenue,
                            currency,
                        )}
                        description="Totale fatture emesse nel periodo"
                        icon={Euro}
                        tone="pink"
                    />

                    <DashboardStatCard
                        title="Incassi"
                        value={formatCurrency(
                            dashboard.finances.collections,
                            currency,
                        )}
                        description="Pagamenti completati nel periodo"
                        icon={Wallet}
                        tone="blue"
                    />

                    <DashboardStatCard
                        title="Da ricevere"
                        value={formatCurrency(
                            dashboard.finances.receivable,
                            currency,
                        )}
                        description="Saldo aperto delle fatture emesse"
                        icon={CreditCard}
                        tone="purple"
                    />

                </div>
            </section>

            {/* Appointments summary */}
            <section className="glass-panel rounded-card p-5 sm:p-6">

                <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 className="text-sm font-semibold">
                            Riepilogo appuntamenti di oggi
                        </h2>

                        <p className="mt-1 text-[11px] text-content-muted">
                            Distribuzione degli appuntamenti per stato
                        </p>
                    </div>

                    <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] text-content-muted">
                        {new Intl.DateTimeFormat('it-IT', {
                            dateStyle: 'long',
                            timeZone: dashboard.tenant.timezone,
                        }).format(new Date())}
                    </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">

                    <div className="rounded-xl border border-violet-200/20 bg-violet-200/[0.08] p-3">
                        <p className="text-[10px] text-content-muted">
                            Totali
                        </p>

                        <p className="mt-2 text-xl font-bold text-violet-100">
                            {dashboard.appointments_today.total}
                        </p>
                    </div>

                    <div className="rounded-xl border border-emerald-200/20 bg-emerald-200/[0.08] p-3">
                        <p className="text-[10px] text-content-muted">
                            Completati
                        </p>

                        <p className="mt-2 text-xl font-bold text-emerald-100">
                            {dashboard.appointments_today.completed}
                        </p>
                    </div>

                    <div className="rounded-xl border border-cyan-200/20 bg-cyan-200/[0.08] p-3">
                        <p className="text-[10px] text-content-muted">
                            In attesa
                        </p>

                        <p className="mt-2 text-xl font-bold text-cyan-100">
                            {dashboard.appointments_today.waiting}
                        </p>
                    </div>

                    <div className="rounded-xl border border-amber-200/20 bg-amber-200/[0.08] p-3">
                        <p className="text-[10px] text-content-muted">
                            In corso
                        </p>

                        <p className="mt-2 text-xl font-bold text-amber-100">
                            {dashboard.appointments_today.in_progress}
                        </p>
                    </div>

                    <div className="rounded-xl border border-rose-200/20 bg-rose-200/[0.08] p-3">
                        <p className="text-[10px] text-content-muted">
                            Cancellati
                        </p>

                        <p className="mt-2 text-xl font-bold text-rose-100">
                            {dashboard.appointments_today.cancelled}
                        </p>
                    </div>

                </div>

            </section>

            {/* Charts */}
            <section className="space-y-4">

                <div>
                    <h2 className="text-sm font-semibold text-content">
                        Analisi e andamento
                    </h2>

                    <p className="mt-1 text-[11px] text-content-muted">
                        Indicatori aggregati per il periodo selezionato.
                    </p>
                </div>

                <DashboardCharts
                    chart={dashboard.chart}
                    topTreatments={dashboard.top_treatments}
                    currency={currency}
                />

            </section>

            {/* Operational sections */}
            <section className="space-y-4">

                <div>
                    <h2 className="text-sm font-semibold text-content">
                        Attività dello studio
                    </h2>

                    <p className="mt-1 text-[11px] text-content-muted">
                        Prossimi appuntamenti, attività e comunicazioni.
                    </p>
                </div>

                <div className="grid min-w-0 gap-5 xl:grid-cols-2">

                    <UpcomingAppointments
                        appointments={dashboard.upcoming_appointments}
                    />

                    <RecentActivityList
                        activities={dashboard.recent_activity}
                    />

                    <DashboardNotifications
                        notifications={dashboard.notifications.items}
                        unreadNotifications={dashboard.notifications.unread_count}
                    />

                    {/* Additional summary */}
                    <section className="glass-panel rounded-card p-5 sm:p-6">
                        <div className="mb-5 flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-200/20 bg-violet-200/10 text-violet-100">
                                <Activity size={19} />
                            </div>

                            <div>
                                <h3 className="text-sm font-semibold">
                                    Stato dello studio
                                </h3>

                                <p className="mt-1 text-[11px] text-content-muted">
                                    Informazioni generali
                                </p>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-xs text-content-muted">
                                    Studio
                                </span>

                                <span className="truncate text-xs font-semibold text-content">
                                    {dashboard.tenant.name}
                                </span>
                            </div>

                            <div className="h-px bg-white/10" />

                            <div className="flex items-center justify-between gap-3">
                                <span className="text-xs text-content-muted">
                                    Professionisti attivi
                                </span>

                                <span className="text-xs font-semibold text-content">
                                    {dashboard.dentists.length}
                                </span>
                            </div>

                            <div className="h-px bg-white/10" />

                            <div className="flex items-center justify-between gap-3">
                                <span className="text-xs text-content-muted">
                                    Fuso orario
                                </span>

                                <span className="text-xs font-semibold text-content">
                                    {dashboard.tenant.timezone}
                                </span>
                            </div>

                            <div className="h-px bg-white/10" />

                            <div className="flex items-center justify-between gap-3">
                                <span className="text-xs text-content-muted">
                                    Valuta
                                </span>

                                <span className="text-xs font-semibold text-content">
                                    {currency}
                                </span>
                            </div>
                        </div>
                    </section>

                </div>

            </section>

            <p className="text-center text-[10px] text-content-subtle">
                Dati caricati dal database dello studio autenticato.
            </p>

        </div>
    )
}
