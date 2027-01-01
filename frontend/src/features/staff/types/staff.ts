export type StaffStatus = 'active' | 'suspended'

export type StaffRoleSlug =
    | 'owner'
    | 'admin'
    | 'dentist'
    | 'hygienist'
    | 'assistant'
    | 'receptionist'
    | 'accountant'

export type StaffInvitationStatus =
    | 'pending'
    | 'expired'
    | 'accepted'
    | 'revoked'

export interface StaffRole {
    id: number
    name: string
    slug: StaffRoleSlug
    description?: string | null
}

export interface StaffAvailability {
    id: number
    dentist_id: number
    day_of_week: number
    start_time: string
    end_time: string
    effective_from: string | null
    effective_until: string | null
    is_active?: boolean
}

export interface StaffTimeOff {
    id: number
    dentist_id: number
    start_at: string
    end_at: string
    type: string
    reason: string | null
    status: 'pending' | 'approved' | 'rejected'
}

export interface StaffProfessionalProfile {
    id: number
    professional_license_number: string | null
    specialization: string | null
    biography: string | null
    calendar_color: string
    is_active: boolean
    availabilities?: StaffAvailability[]
    time_off?: StaffTimeOff[]
}

export interface StaffMember {
    id: number
    user_id: number
    first_name: string | null
    last_name: string | null
    phone: string | null
    email: string | null
    account_name: string | null
    email_verified_at: string | null
    status: StaffStatus
    joined_at: string | null
    role: StaffRole | null
    professional_profile: StaffProfessionalProfile | null
}

export interface StaffInvitation {
    id: number
    first_name: string
    last_name: string
    email: string
    phone: string | null
    role: StaffRole | null
    status: StaffInvitationStatus
    expires_at: string
    accepted_at: string | null
    revoked_at: string | null
    created_at: string
    creator: {
        id: number
        name: string
    } | null
}

export interface PaginationResponse<T> {
    current_page: number
    data: T[]
    from: number | null
    to: number | null
    last_page: number
    per_page: number
    total: number
}

export interface StaffFilters {
    search?: string
    status?: StaffStatus
    role?: string
    page?: number
    per_page?: number
}

export interface StaffInvitationFilters {
    search?: string
    status?: StaffInvitationStatus
    page?: number
    per_page?: number
}

export interface StaffPayload {
    first_name: string
    last_name: string
    phone: string | null
    role_id: number
    professional_license_number?: string | null
    specialization?: string | null
    biography?: string | null
    calendar_color?: string
}

export interface StaffInvitationPayload {
    first_name: string
    last_name: string
    email: string
    phone: string | null
    role_id: number
    professional_license_number?: string | null
    specialization?: string | null
    biography?: string | null
    calendar_color?: string
}

export interface StaffDirectoryResponse {
    message?: string
    staff?: StaffMember
}

export interface StaffInvitationResponse {
    message: string
    invitation: StaffInvitation
}

export interface StaffRolesResponse {
    roles: StaffRole[]
}

export interface StaffStatusResponse {
    message: string
    staff: StaffMember
}

export interface StaffInvitationDirectoryResponse {
    data: StaffInvitation[]
    current_page: number
    last_page: number
    per_page: number
    total: number
    from: number | null
    to: number | null
}