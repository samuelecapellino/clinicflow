
import {
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    RefreshCw,
    Plus,
} from 'lucide-react'

import { Button } from '../../../components/ui/button'
import type { CalendarView } from '../types/calendar'

interface CalendarToolbarProps {
    title: string
    view: CalendarView
    loading: boolean
    onViewChange: (view: CalendarView) => void
    onNewAppointment: () => void
    onPrevious: () => void
    onNext: () => void
    onToday: () => void
    onRefresh: () => void
}

const views: { value: CalendarView; label: string }[] = [
    { value: 'day', label: 'Giorno' },
    { value: 'week', label: 'Settimana' },
    { value: 'month', label: 'Mese' },
]

export function CalendarToolbar({
    title,
    view,
    loading,
    onViewChange,
    onNewAppointment,
    onPrevious,
    onNext,
    onToday,
    onRefresh,
}: CalendarToolbarProps) {
    return (
        <div className="glass-panel rounded-2xl p-4 sm:p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">

                {/* Period heading */}
                <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-300/25 bg-gradient-to-br from-violet-400/20 to-cyan-400/20 text-violet-200">
                        <CalendarDays size={21} />
                    </div>

                    <div className="min-w-0">
                        <p className="text-xs font-medium uppercase tracking-[0.13em] text-content-subtle">
                            Periodo visualizzato
                        </p>

                        <h2 className="mt-1 truncate text-base font-bold capitalize text-content sm:text-lg">
                            {title}
                        </h2>
                    </div>
                </div>

                {/* Calendar controls */}
                <div className="flex flex-wrap items-center gap-2">

                    {/* Today */}
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onToday}
                    >
                        Oggi
                    </Button>

                    {/* Previous / Next */}
                    <div className="flex items-center gap-1">
                        <Button
                            variant="ghost"
                            size="sm"
                            className="!px-2.5"
                            onClick={onPrevious}
                            aria-label="Periodo precedente"
                        >
                            <ChevronLeft size={18} />
                        </Button>

                        <Button
                            variant="ghost"
                            size="sm"
                            className="!px-2.5"
                            onClick={onNext}
                            aria-label="Periodo successivo"
                        >
                            <ChevronRight size={18} />
                        </Button>
                    </div>

                    {/* View selector */}
                    <div className="flex rounded-xl border border-white/15 bg-white/[0.05] p-1">
                        {views.map((item) => (
                            <button
                                key={item.value}
                                type="button"
                                onClick={() => onViewChange(item.value)}
                                aria-pressed={view === item.value}
                                className={`
                                    rounded-lg px-3 py-2 text-xs font-semibold
                                    transition-all duration-200
                                    ${view === item.value
                                        ? 'bg-gradient-to-r from-violet-300/30 to-cyan-300/20 text-white shadow-inner'
                                        : 'text-content-muted hover:bg-white/10 hover:text-white'
                                    }
                                `}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    {/* Refresh */}
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onRefresh}
                        disabled={loading}
                        aria-label="Aggiorna calendario"
                    >
                        <RefreshCw
                            size={15}
                            className={loading ? 'animate-spin' : ''}
                        />
                        <span className="hidden sm:inline">
                            Aggiorna
                        </span>
                    </Button>

                    {/* New appointment */}
                    <Button
                        size="sm"
                        onClick={onNewAppointment}
                    >
                        <Plus size={16} />
                        Nuovo appuntamento
                    </Button>

                </div>
            </div>
        </div>
    )
}
