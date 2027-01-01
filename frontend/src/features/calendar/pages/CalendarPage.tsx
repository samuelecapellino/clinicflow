import { useEffect, useMemo, useState } from 'react'
import { isAxiosError } from 'axios'
import {
    AlertCircle,
    CalendarDays,
    Clock3,
} from 'lucide-react'

import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'

import {
    CalendarFilters as CalendarFiltersPanel,
    type CalendarFilterValues,
} from '../components/CalendarFilters'

import { CalendarToolbar } from '../components/CalendarToolbar'
import { CalendarGrid } from '../components/CalendarGrid'
import { AppointmentModal } from '../components/AppointmentModal'
import { AppointmentDetailsModal } from '../components/AppointmentDetailsModal'
import { ScheduleManagementPanel } from '../components/ScheduleManagementPanel'

import { getCalendar } from '../services/calendarServices'

import type {
    CalendarAppointment,
    CalendarView,
    CalendarResponse,
} from '../types/calendar'

import {
    addDays,
    addMonths,
    formatCalendarHeading,
    getDateKey,
    getVisibleDateRange,
} from '../utils/calendarDate'

interface ApiErrorResponse {
    message?: string
    errors?: Record<string, string[]>
}

type CalendarSection = 'appointments' | 'schedule'

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiErrorResponse>(error)) {
        const validationMessages = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()

        return (
            validationMessages[0]
            ?? error.response?.data?.message
            ?? 'Non è stato possibile caricare il calendario.'
        )
    }

    return 'Si è verificato un errore durante il caricamento del calendario.'
}

const initialFilters: CalendarFilterValues = {
    dentist_id: null,
    room_id: null,
    treatment_id: null,
    status: null,
}

export function CalendarPage() {
    const browserTimezone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid'

    const [section, setSection] =
        useState<CalendarSection>('appointments')

    const [view, setView] = useState<CalendarView>('week')

    const [anchorDate, setAnchorDate] = useState(() =>
        getDateKey(new Date(), browserTimezone),
    )

    const [filters, setFilters] =
        useState<CalendarFilterValues>(initialFilters)

    const [calendar, setCalendar] =
        useState<CalendarResponse | null>(null)

    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [refreshKey, setRefreshKey] = useState(0)

    const [showCreateModal, setShowCreateModal] = useState(false)

    const [selectedAppointment, setSelectedAppointment] =
        useState<CalendarAppointment | null>(null)

    const dateRange = useMemo(
        () => getVisibleDateRange(anchorDate, view),
        [anchorDate, view],
    )

    const timezone = calendar?.tenant.timezone || browserTimezone

    useEffect(() => {
        let active = true

        async function loadCalendar() {
            setLoading(true)
            setError(null)

            try {
                const response = await getCalendar({
                    from: dateRange.from,
                    to: dateRange.to,
                    dentist_id: filters.dentist_id,
                    room_id: filters.room_id,
                    treatment_id: filters.treatment_id,
                    status: filters.status,
                })

                if (active) {
                    setCalendar(response)
                }
            } catch (requestError: unknown) {
                if (active) {
                    setError(getErrorMessage(requestError))
                }
            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        void loadCalendar()

        return () => {
            active = false
        }
    }, [
        dateRange.from,
        dateRange.to,
        filters.dentist_id,
        filters.room_id,
        filters.treatment_id,
        filters.status,
        refreshKey,
    ])

    function navigatePrevious() {
        setAnchorDate((current) => {
            if (view === 'day') {
                return addDays(current, -1)
            }

            if (view === 'week') {
                return addDays(current, -7)
            }

            return addMonths(current, -1)
        })
    }

    function navigateNext() {
        setAnchorDate((current) => {
            if (view === 'day') {
                return addDays(current, 1)
            }

            if (view === 'week') {
                return addDays(current, 7)
            }

            return addMonths(current, 1)
        })
    }

    function navigateToday() {
        setAnchorDate(getDateKey(new Date(), timezone))
    }

    function refreshCalendar() {
        setRefreshKey((current) => current + 1)
    }

    function handleAppointmentSaved() {
        setSelectedAppointment(null)
        refreshCalendar()
    }

    const heading = formatCalendarHeading(
        anchorDate,
        dateRange,
        view,
    )

    return (
        <section className="space-y-6">

            {/* Page heading */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">
                        ClinicFlow / Operatività
                    </p>

                    <h1 className="mt-2 text-2xl font-bold tracking-tight text-content sm:text-3xl">
                        Calendario
                    </h1>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-content-muted">
                        {section === 'appointments'
                            ? 'Organizza gli appuntamenti e consulta la disponibilità dei professionisti dello studio.'
                            : 'Configura gli orari dello studio e gestisci le disponibilità delle risorse.'
                        }
                    </p>
                </div>

                {calendar && (
                    <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.055] px-3 py-2">
                        <CalendarDays
                            size={16}
                            className="text-cyan-200"
                        />

                        <div>
                            <p className="text-[10px] uppercase tracking-wide text-content-subtle">
                                Studio attivo
                            </p>

                            <p className="max-w-52 truncate text-xs font-semibold text-content">
                                {calendar.tenant.name}
                            </p>
                        </div>
                    </div>
                )}
            </div>

            {/* Internal calendar navigation */}
            <div className="glass-panel flex flex-wrap gap-2 rounded-2xl p-2">
                <button
                    type="button"
                    onClick={() => setSection('appointments')}
                    aria-pressed={section === 'appointments'}
                    className={`
                        flex min-h-10 items-center gap-2 rounded-xl px-4 py-2
                        text-xs font-semibold transition
                        ${section === 'appointments'
                            ? 'border border-white/20 bg-gradient-to-r from-violet-300/25 to-cyan-300/15 text-white shadow-sm'
                            : 'border border-transparent text-content-muted hover:bg-white/10 hover:text-white'
                        }
                    `}
                >
                    <CalendarDays size={16} />
                    Appuntamenti
                </button>

                <button
                    type="button"
                    onClick={() => setSection('schedule')}
                    aria-pressed={section === 'schedule'}
                    className={`
                        flex min-h-10 items-center gap-2 rounded-xl px-4 py-2
                        text-xs font-semibold transition
                        ${section === 'schedule'
                            ? 'border border-white/20 bg-gradient-to-r from-violet-300/25 to-cyan-300/15 text-white shadow-sm'
                            : 'border border-transparent text-content-muted hover:bg-white/10 hover:text-white'
                        }
                    `}
                >
                    <Clock3 size={16} />
                    Orari e disponibilità
                </button>
            </div>

            {/* Schedule management */}
            {section === 'schedule' ? (
                <ScheduleManagementPanel timezone={timezone} />
            ) : (
                <>
                    {/* Appointment navigation */}
                    <CalendarToolbar
                        title={heading}
                        view={view}
                        loading={loading}
                        onViewChange={setView}
                        onPrevious={navigatePrevious}
                        onNext={navigateNext}
                        onToday={navigateToday}
                        onRefresh={refreshCalendar}
                        onNewAppointment={() => setShowCreateModal(true)}
                    />

                    {/* Filters */}
                    {calendar && (
                        <CalendarFiltersPanel
                            dentists={calendar.dentists}
                            rooms={calendar.rooms}
                            treatments={calendar.treatments}
                            values={filters}
                            onChange={setFilters}
                        />
                    )}

                    {/* Summary */}
                    {calendar && (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-xs text-content-muted">
                                <Clock3 size={15} className="text-violet-300" />

                                <span>
                                    {calendar.appointments.length}{' '}
                                    {calendar.appointments.length === 1
                                        ? 'appuntamento'
                                        : 'appuntamenti'}{' '}
                                    nel periodo visualizzato
                                </span>
                            </div>

                            <span className="text-[11px] text-content-subtle">
                                Fuso orario: {timezone}
                            </span>
                        </div>
                    )}

                    {/* Loading */}
                    {loading && !calendar && (
                        <Card className="flex min-h-72 flex-col items-center justify-center p-8 text-center">
                            <div className="h-10 w-10 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />

                            <h2 className="mt-5 text-sm font-semibold text-content">
                                Caricamento calendario
                            </h2>

                            <p className="mt-2 text-xs text-content-subtle">
                                Stiamo recuperando appuntamenti e disponibilità.
                            </p>
                        </Card>
                    )}

                    {/* Error */}
                    {error && (
                        <Card className="border-rose-300/20 p-5">
                            <div className="flex items-start gap-3">
                                <AlertCircle
                                    size={21}
                                    className="mt-0.5 shrink-0 text-rose-300"
                                />

                                <div className="min-w-0 flex-1">
                                    <h2 className="text-sm font-semibold text-rose-100">
                                        Impossibile caricare il calendario
                                    </h2>

                                    <p className="mt-1 text-sm leading-6 text-rose-200/80">
                                        {error}
                                    </p>

                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        className="mt-4"
                                        onClick={refreshCalendar}
                                    >
                                        Riprova
                                    </Button>
                                </div>
                            </div>
                        </Card>
                    )}

                    {/* Calendar content */}
                    {calendar && (
                        <div className="relative">
                            {loading && (
                                <div className="absolute right-3 top-3 z-10 rounded-full border border-white/15 bg-[#20264b]/90 px-3 py-1.5 text-[10px] font-semibold text-cyan-100 shadow-lg">
                                    Aggiornamento...
                                </div>
                            )}

                            <CalendarGrid
                                view={view}
                                anchorDate={anchorDate}
                                from={dateRange.from}
                                to={dateRange.to}
                                appointments={calendar.appointments}
                                timezone={timezone}
                                onAppointmentSelect={setSelectedAppointment}
                            />
                        </div>
                    )}

                    {/* New appointment modal */}
                    {showCreateModal && calendar && (
                        <AppointmentModal
                            initialDate={anchorDate}
                            timezone={calendar.tenant.timezone}
                            dentists={calendar.dentists}
                            rooms={calendar.rooms}
                            treatments={calendar.treatments}
                            onClose={() => setShowCreateModal(false)}
                            onSaved={() => {
                                setShowCreateModal(false)
                                refreshCalendar()
                            }}
                        />
                    )}

                    {/* Appointment details modal */}
                    {selectedAppointment && (
                        <AppointmentDetailsModal
                            key={selectedAppointment.id}
                            appointment={selectedAppointment}
                            timezone={timezone}
                            onClose={() => setSelectedAppointment(null)}
                            onSaved={handleAppointmentSaved}
                        />
                    )}
                </>
            )}
        </section>
    )
}