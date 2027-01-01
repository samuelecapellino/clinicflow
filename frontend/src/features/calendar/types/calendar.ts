export type AppointmentStatus =
    | 'scheduled'
    | 'confirmed'
    | 'checked_in'
    | 'in_progress'
    | 'completed'
    | 'cancelled'
    | 'no_show'

export type CalendarView = 'day' | 'week' | 'month'

export interface CalendarFilters {
    from: string
    to: string
    dentist_id?: number | null
    room_id?: number | null
    treatment_id?: number | null
    status?: AppointmentStatus | null
}

export interface CalendarTenant {
    id: number
    name: string
    timezone: string
    currency: string
}

export interface CalendarPatient {
    id: number | null
    name: string
}

export interface CalendarDentist {
    id: number
    name: string
    specialization: string | null
    calendar_color: string
}

export interface CalendarRoom {
    id: number
    name: string
    code: string | null
    type: string | null
}

export type CalendarEquipmentStatus =
    | 'operational'
    | 'maintenance'
    | 'out_of_service'
    | 'retired'

export interface CalendarEquipment {
    id: number
    code: string
    name: string
    status: CalendarEquipmentStatus
    room_id: number | null
}

export interface CalendarTreatment {
    id: number
    name: string | null
    price: number
    duration_minutes: number
    quantity: number
}

export interface CalendarAppointment {
    id: number
    title: string
    start_at: string | null
    end_at: string | null
    status: AppointmentStatus

    patient: CalendarPatient

    dentist: {
        id: number | null
        name: string | null
        specialization: string | null
        calendar_color: string | null
    }

    room: {
        id: number
        name: string
    } | null

    treatments: CalendarTreatment[]
    equipments: CalendarEquipment[]
}

export interface DentistAvailability {
    id: number
    dentist_id: number
    day_of_week: number
    start_time: string
    end_time: string
    effective_from: string | null
    effective_until: string | null
}

export interface DentistTimeOff {
    id: number
    dentist_id: number
    start_at: string | null
    end_at: string | null
    kind: 'unavailable'
}

export interface CalendarResponse {
    tenant: CalendarTenant
    filters: CalendarFilters
    appointments: CalendarAppointment[]
    dentists: CalendarDentist[]
    rooms: CalendarRoom[]
    treatments: {
        id: number
        name: string
        duration_minutes: number
        price: number
    }[]
    availabilities: DentistAvailability[]
    time_off: DentistTimeOff[]
}

export interface PatientSearchResult {
    id: number
    patient_number: string
    first_name: string
    last_name: string
}

export interface AppointmentTreatmentInput {
    treatment_id: number
    quantity: number
    notes?: string | null
}

export interface CreateAppointmentPayload {
    patient_id: number
    dentist_id: number
    room_id?: number | null
    equipment_ids?: number[]
    start_at: string
    end_at: string
    title?: string | null
    notes?: string | null
    treatments?: AppointmentTreatmentInput[]
}

export interface UpdateAppointmentPayload {
    start_at: string
    end_at: string
    equipment_ids?: number[]
    title?: string | null
    notes?: string | null
    treatments?: AppointmentTreatmentInput[]
}

export interface AppointmentMutationResponse {
    message: string
    appointment: {
        id: number
        status: AppointmentStatus
        [key: string]: unknown
    }
}