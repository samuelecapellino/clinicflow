import type { CalendarView } from '../types/calendar'

export interface CalendarDateRange {
    from: string
    to: string
}

export function getDateKey(
    date: Date,
    timezone: string,
): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(date)

    const values = Object.fromEntries(
        parts.map((part) => [part.type, part.value]),
    )

    return `${values.year}-${values.month}-${values.day}`
}

export function addDays(dateKey: string, amount: number): string {
    const [year, month, day] = dateKey.split('-').map(Number)

    const date = new Date(Date.UTC(year, month - 1, day))
    date.setUTCDate(date.getUTCDate() + amount)

    return date.toISOString().slice(0, 10)
}

export function addMonths(dateKey: string, amount: number): string {
    const [year, month, day] = dateKey.split('-').map(Number)

    const target = new Date(Date.UTC(year, month - 1 + amount, 1))

    const lastDay = new Date(
        Date.UTC(
            target.getUTCFullYear(),
            target.getUTCMonth() + 1,
            0,
        ),
    ).getUTCDate()

    const safeDay = Math.min(day, lastDay)

    return [
        target.getUTCFullYear(),
        String(target.getUTCMonth() + 1).padStart(2, '0'),
        String(safeDay).padStart(2, '0'),
    ].join('-')
}

export function getWeekStart(dateKey: string): string {
    const [year, month, day] = dateKey.split('-').map(Number)
    const date = new Date(Date.UTC(year, month - 1, day))

    const weekday = date.getUTCDay()
    const offset = weekday === 0 ? -6 : 1 - weekday

    return addDays(dateKey, offset)
}

export function getVisibleDateRange(
    anchorDate: string,
    view: CalendarView,
): CalendarDateRange {
    if (view === 'day') {
        return {
            from: anchorDate,
            to: anchorDate,
        }
    }

    if (view === 'week') {
        const from = getWeekStart(anchorDate)

        return {
            from,
            to: addDays(from, 6),
        }
    }

    const [year, month] = anchorDate.split('-').map(Number)

    const firstDay = `${year}-${String(month).padStart(2, '0')}-01`

    const lastDay = new Date(
        Date.UTC(year, month, 0),
    ).toISOString().slice(0, 10)

    const from = getWeekStart(firstDay)
    const lastWeekStart = getWeekStart(lastDay)

    return {
        from,
        to: addDays(lastWeekStart, 6),
    }
}

export function getDateKeysInRange(
    from: string,
    to: string,
): string[] {
    const dates: string[] = []

    for (
        let current = from;
        current <= to;
        current = addDays(current, 1)
    ) {
        dates.push(current)
    }

    return dates
}

export function formatDateKey(
    dateKey: string,
    options: Intl.DateTimeFormatOptions = {},
): string {
    const [year, month, day] = dateKey.split('-').map(Number)

    return new Intl.DateTimeFormat('it-IT', {
        timeZone: 'UTC',
        ...options,
    }).format(new Date(Date.UTC(year, month - 1, day)))
}

export function formatCalendarHeading(
    anchorDate: string,
    range: CalendarDateRange,
    view: CalendarView,
): string {
    if (view === 'day') {
        return formatDateKey(anchorDate, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        })
    }

    if (view === 'month') {
        return formatDateKey(anchorDate, {
            month: 'long',
            year: 'numeric',
        })
    }

    const [fromYear, fromMonth] = range.from.split('-')
    const [toYear, toMonth] = range.to.split('-')

    if (fromYear === toYear && fromMonth === toMonth) {
        const fromDay = Number(range.from.slice(8, 10))
        const toDay = Number(range.to.slice(8, 10))

        const monthYear = formatDateKey(range.to, {
            month: 'long',
            year: 'numeric',
        })

        return `${fromDay} – ${toDay} ${monthYear}`
    }

    return `${formatDateKey(range.from, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    })} – ${formatDateKey(range.to, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    })}`
}

export function formatTime(
    value: string | null,
    timezone: string,
): string {
    if (!value) {
        return '--:--'
    }

    return new Intl.DateTimeFormat('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: timezone,
    }).format(new Date(value))
}

export function getDateKeyFromIso(
    value: string,
    timezone: string,
): string {
    return getDateKey(new Date(value), timezone)
}
