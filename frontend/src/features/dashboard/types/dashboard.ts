export type DashboardPeriod = '7d' | '30d' | '90d' | '12m'

export interface DashboardFilters {
    period: DashboardPeriod
    dentist_id?: number | null
}

export interface AvailableDashboardFilters {
    period: DashboardPeriod
    dentist_id: number | null
    from: string
    to: string
    available_periods: DashboardPeriod[]
}

export interface TodayAppointments {
    total: number
    completed: number
    cancelled: number
    waiting: number
    in_progress: number
    no_show: number
}

export interface PatientStatistics {
    total: number
    new_in_period: number
}

export interface FinancialStatistics {
    revenue: number
    collections: number
    receivable: number
    currency: string
}

export interface DashboardChartPoint {
    date: string
    appointments: number
    cancellations: number
    revenue: number
    collections: number
}

export interface TopTreatment {
    id: number
    name: string
    quantity: number
}

export interface UpcomingAppointment {
    id: number
    patient: string
    dentist: string | null
    room: string | null
    title: string | null
    status: string
    start_at: string | null
    end_at: string | null
}

export interface RecentActivity {
    id: number
    event: string
    user: string
    created_at: string | null
}

export interface DashboardNotification {
    id: string
    type: string
    title: string
    message: string | null
    read_at: string | null
    created_at: string | null
}

export interface DashboardNotifications {
    unread_count: number
    items: DashboardNotification[]
}

export interface DashboardDentist {
    id: number
    name: string
    specialization: string | null
    calendar_color: string
}

export interface DashboardTenant {
    id: number
    name: string
    currency: string
    timezone: string
}

export interface DashboardResponse {
    tenant: DashboardTenant
    filters: AvailableDashboardFilters
    appointments_today: TodayAppointments
    patients: PatientStatistics
    finances: FinancialStatistics
    chart: DashboardChartPoint[]
    top_treatments: TopTreatment[]
    upcoming_appointments: UpcomingAppointment[]
    recent_activity: RecentActivity[]
    notifications: DashboardNotifications
    dentists: DashboardDentist[]
}
