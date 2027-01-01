import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

import {
    Activity,
    BarChart3,
    Euro,
    TrendingDown,
} from 'lucide-react'

import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts'

import type {
    DashboardChartPoint,
    TopTreatment,
} from '../types/dashboard'

interface DashboardChartsProps {
    chart: DashboardChartPoint[]
    topTreatments: TopTreatment[]
    currency: string
}

function formatAxisDate(value: string): string {
    if (value.length === 7) {
        const [year, month] = value.split('-')
        return `${month}/${year.slice(2)}`
    }

    const date = new Date(`${value}T12:00:00`)

    return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: '2-digit',
    }).format(date)
}

function formatMoney(value: number, currency: string): string {
    return new Intl.NumberFormat('it-IT', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
    }).format(value)
}

interface ChartPanelProps {
    title: string
    description: string
    icon: LucideIcon
    children: ReactNode
    tone?: 'default' | 'violet' | 'pink' | 'cyan'
}

function ChartPanel({
    title,
    description,
    icon: Icon,
    children,
    tone = 'default',
}: ChartPanelProps) {
    const tones = {
        default: 'glass-panel',
        violet: 'glass-panel-violet',
        pink: 'glass-panel-pink',
        cyan: 'glass-panel-cyan',
    }

    return (
        <section
            className={`${tones[tone]} min-w-0 rounded-card p-5 sm:p-6`}
        >
            <div className="mb-5 flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white">
                    <Icon size={19} />
                </div>

                <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-content">
                        {title}
                    </h3>

                    <p className="mt-1 text-[11px] text-content-muted">
                        {description}
                    </p>
                </div>
            </div>

            {children}
        </section>
    )
}

/**
 * Stato vuoto compatto.
 * Non modifica le dimensioni dei grafici quando sono presenti dati.
 */
function EmptyChart() {
    return (
        <div className="flex min-h-[118px] items-center gap-4 rounded-xl border border-dashed border-white/10 bg-white/[0.025] px-4 py-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-content-subtle">
                <BarChart3 size={19} strokeWidth={1.7} />
            </div>

            <div className="min-w-0">
                <p className="text-xs font-semibold text-content-muted">
                    Nessun dato disponibile
                </p>

                <p className="mt-1 max-w-sm text-[11px] leading-5 text-content-subtle">
                    I dati appariranno quando saranno registrate
                    attività nel periodo selezionato.
                </p>
            </div>
        </div>
    )
}

export function DashboardCharts({
    chart,
    topTreatments,
    currency,
}: DashboardChartsProps) {

    const hasAppointments = chart.some(
        (point) => point.appointments > 0,
    )

    const hasRevenue = chart.some(
        (point) => point.revenue > 0 || point.collections > 0,
    )

    const hasCancellations = chart.some(
        (point) => point.cancellations > 0,
    )

    const hasTreatments = topTreatments.length > 0

    const axisStyle = {
        fill: 'rgba(230, 233, 255, 0.65)',
        fontSize: 10,
    }

    const tooltipStyle = {
        backgroundColor: '#22264f',
        border: '1px solid rgba(255,255,255,0.2)',
        borderRadius: '12px',
        color: '#ffffff',
        boxShadow: '0 12px 35px rgba(0,0,0,0.22)',
    }

    return (
        <div className="grid min-w-0 gap-5 xl:grid-cols-2">

            {/* Appointments */}
            <ChartPanel
                title="Andamento appuntamenti"
                description="Appuntamenti registrati nel periodo"
                icon={Activity}
                tone="violet"
            >
                {hasAppointments ? (
                    <div className="h-[270px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chart}>
                                <defs>
                                    <linearGradient
                                        id="appointmentsGradient"
                                        x1="0"
                                        y1="0"
                                        x2="0"
                                        y2="1"
                                    >
                                        <stop
                                            offset="0%"
                                            stopColor="#d8b4fe"
                                            stopOpacity={0.45}
                                        />

                                        <stop
                                            offset="95%"
                                            stopColor="#c084fc"
                                            stopOpacity={0.01}
                                        />
                                    </linearGradient>
                                </defs>

                                <CartesianGrid
                                    stroke="rgba(255,255,255,0.09)"
                                    vertical={false}
                                    strokeDasharray="4 5"
                                />

                                <XAxis
                                    dataKey="date"
                                    tickFormatter={formatAxisDate}
                                    tick={axisStyle}
                                    axisLine={false}
                                    tickLine={false}
                                    minTickGap={22}
                                />

                                <YAxis
                                    tick={axisStyle}
                                    axisLine={false}
                                    tickLine={false}
                                    allowDecimals={false}
                                    width={32}
                                />

                                <Tooltip
                                    contentStyle={tooltipStyle}
                                    labelFormatter={(value) =>
                                        formatAxisDate(String(value))
                                    }
                                />

                                <Area
                                    type="monotone"
                                    dataKey="appointments"
                                    name="Appuntamenti"
                                    stroke="#d8b4fe"
                                    strokeWidth={2.8}
                                    fill="url(#appointmentsGradient)"
                                    activeDot={{
                                        r: 5,
                                        fill: '#e9d5ff',
                                        stroke: '#a855f7',
                                        strokeWidth: 2,
                                    }}
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                ) : (
                    <EmptyChart />
                )}
            </ChartPanel>

            {/* Revenue */}
            <ChartPanel
                title="Andamento finanziario"
                description="Fatture emesse e pagamenti completati"
                icon={Euro}
                tone="cyan"
            >
                {hasRevenue ? (
                    <div className="h-[270px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={chart}>
                                <CartesianGrid
                                    stroke="rgba(255,255,255,0.09)"
                                    vertical={false}
                                    strokeDasharray="4 5"
                                />

                                <XAxis
                                    dataKey="date"
                                    tickFormatter={formatAxisDate}
                                    tick={axisStyle}
                                    axisLine={false}
                                    tickLine={false}
                                    minTickGap={22}
                                />

                                <YAxis
                                    tick={axisStyle}
                                    axisLine={false}
                                    tickLine={false}
                                    width={48}
                                    tickFormatter={(value) =>
                                        new Intl.NumberFormat('it-IT', {
                                            notation: 'compact',
                                            maximumFractionDigits: 1,
                                        }).format(Number(value))
                                    }
                                />

                                <Tooltip
                                    contentStyle={tooltipStyle}
                                    formatter={(value) =>
                                        formatMoney(
                                            Number(value ?? 0),
                                            currency,
                                        )
                                    }
                                    labelFormatter={(value) =>
                                        formatAxisDate(String(value))
                                    }
                                />

                                <Legend
                                    wrapperStyle={{
                                        fontSize: 11,
                                        color: '#e2e8f0',
                                    }}
                                />

                                <Line
                                    type="monotone"
                                    dataKey="revenue"
                                    name="Fatturato"
                                    stroke="#a5b4fc"
                                    strokeWidth={2.8}
                                    dot={false}
                                    activeDot={{ r: 5 }}
                                />

                                <Line
                                    type="monotone"
                                    dataKey="collections"
                                    name="Incassi"
                                    stroke="#67e8f9"
                                    strokeWidth={2.8}
                                    dot={false}
                                    activeDot={{ r: 5 }}
                                />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                ) : (
                    <EmptyChart />
                )}
            </ChartPanel>

            {/* Top treatments */}
            <ChartPanel
                title="Trattamenti più frequenti"
                description="Quantità registrate nel periodo"
                icon={BarChart3}
                tone="pink"
            >
                {hasTreatments ? (
                    <div className="h-[270px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={topTreatments}
                                layout="vertical"
                                margin={{
                                    top: 4,
                                    right: 12,
                                    left: 8,
                                    bottom: 4,
                                }}
                            >
                                <CartesianGrid
                                    stroke="rgba(255,255,255,0.08)"
                                    horizontal={false}
                                />

                                <XAxis
                                    type="number"
                                    tick={axisStyle}
                                    axisLine={false}
                                    tickLine={false}
                                    allowDecimals={false}
                                />

                                <YAxis
                                    dataKey="name"
                                    type="category"
                                    width={115}
                                    tick={{
                                        ...axisStyle,
                                        fontSize: 10,
                                    }}
                                    axisLine={false}
                                    tickLine={false}
                                />

                                <Tooltip
                                    contentStyle={tooltipStyle}
                                    cursor={{
                                        fill: 'rgba(255,255,255,0.05)',
                                    }}
                                />

                                <Bar
                                    dataKey="quantity"
                                    name="Quantità"
                                    fill="#f9a8d4"
                                    radius={[0, 7, 7, 0]}
                                    maxBarSize={24}
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                ) : (
                    <EmptyChart />
                )}
            </ChartPanel>

            {/* Cancellations */}
            <ChartPanel
                title="Cancellazioni"
                description="Appuntamenti cancellati nel periodo"
                icon={TrendingDown}
                tone="default"
            >
                {hasCancellations ? (
                    <div className="h-[270px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chart}>
                                <CartesianGrid
                                    stroke="rgba(255,255,255,0.09)"
                                    vertical={false}
                                    strokeDasharray="4 5"
                                />

                                <XAxis
                                    dataKey="date"
                                    tickFormatter={formatAxisDate}
                                    tick={axisStyle}
                                    axisLine={false}
                                    tickLine={false}
                                    minTickGap={22}
                                />

                                <YAxis
                                    tick={axisStyle}
                                    axisLine={false}
                                    tickLine={false}
                                    allowDecimals={false}
                                    width={32}
                                />

                                <Tooltip
                                    contentStyle={tooltipStyle}
                                    labelFormatter={(value) =>
                                        formatAxisDate(String(value))
                                    }
                                />

                                <Bar
                                    dataKey="cancellations"
                                    name="Cancellazioni"
                                    fill="#f0abfc"
                                    radius={[7, 7, 0, 0]}
                                    maxBarSize={28}
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                ) : (
                    <EmptyChart />
                )}
            </ChartPanel>

        </div>
    )
}
