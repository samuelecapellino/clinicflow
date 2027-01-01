export type PatientStatus = 'active' | 'archived' | 'inactive'

export type PatientDirectoryStatus = 'active' | 'archived' | 'all'

export interface PatientDentist {
    id: number
    name: string
}

export interface PatientListItem {
    id: number
    patient_number: string
    first_name: string
    last_name: string
    email: string | null
    phone: string | null
    date_of_birth: string | null
    reference_dentist: PatientDentist | null
    status: PatientStatus
    created_at: string | null
}

export interface PatientProfile extends PatientListItem {
    gender: string | null
    address: string | null
    city: string | null
    postal_code: string | null
    emergency_contact_name: string | null
    emergency_contact_phone: string | null
    administrative_notes: string | null
    updated_at: string | null
}

export interface PatientAppointment {
    id: number
    title: string | null
    start_at: string | null
    end_at: string | null
    status: string
    dentist_name: string | null
    room_name: string | null
}

export interface PatientSummary {
    active: number
    new_this_month: number
    archived: number
}

export interface PatientCapabilities {
    create: boolean
    update: boolean
    archive: boolean
    restore: boolean
}

export interface PatientPagination {
    current_page: number
    data: PatientListItem[]
    from: number | null
    to: number | null
    last_page: number
    per_page: number
    total: number
}

export interface PatientDirectoryResponse {
    patients: PatientPagination
    summary: PatientSummary
    dentists: PatientDentist[]
    capabilities: PatientCapabilities
}

export interface PatientDetailsResponse {
    patient: PatientProfile
    summary: {
        appointments_total: number
        upcoming_appointments: number
    }
    appointments: PatientAppointment[]
}

export interface PatientFilters {
    search?: string
    status?: PatientDirectoryStatus
    dentist_id?: number
    sort_by?: 'patient_number' | 'first_name' | 'last_name' | 'date_of_birth' | 'created_at'
    sort_direction?: 'asc' | 'desc'
    per_page?: number
    page?: number
}

export interface PatientPayload {
    first_name: string
    last_name: string
    email?: string | null
    phone?: string | null
    date_of_birth?: string | null
    gender?: string | null
    address?: string | null
    city?: string | null
    postal_code?: string | null
    emergency_contact_name?: string | null
    emergency_contact_phone?: string | null
    administrative_notes?: string | null
    reference_dentist_id?: number | null
}

export interface PatientMutationResponse {
    message: string
    patient?: PatientProfile
}