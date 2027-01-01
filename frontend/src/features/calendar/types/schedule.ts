import type {
    CalendarDentist,
    CalendarRoom,
} from './calendar'

export type StudioClosureType =
    | 'public_holiday'
    | 'holiday'
    | 'special_closure'
    | 'other'

export type TimeOffType =
    | 'vacation'
    | 'sick_leave'
    | 'personal'
    | 'training'
    | 'other'

export type TimeOffStatus =
    | 'pending'
    | 'approved'
    | 'rejected'

export type RoomBlockType =
    | 'maintenance'
    | 'repair'
    | 'cleaning'
    | 'other'

export interface ScheduleFilters {
    from: string
    to: string
    dentist_id?: number | null
}

export interface StudioBusinessHour {
    id: number
    day_of_week: number
    start_time: string
    end_time: string
    effective_from: string | null
    effective_until: string | null
    is_active: boolean
}

export interface StudioClosure {
    id: number
    title: string
    type: StudioClosureType
    start_at: string
    end_at: string
    reason: string | null
    is_active: boolean
}

export interface ProfessionalAvailability {
    id: number
    dentist_id: number
    day_of_week: number
    start_time: string
    end_time: string
    effective_from: string | null
    effective_until: string | null
    is_active: boolean
}

export interface ProfessionalTimeOff {
    id: number
    dentist_id: number
    status: TimeOffStatus
    start_at: string
    end_at: string
    kind: 'unavailable'
    type?: TimeOffType
    reason?: string | null
}

export interface RoomBlock {
    id: number
    room_id: number
    room_name: string | null
    type: RoomBlockType
    reason: string | null
    status: 'active' | 'cancelled'
    start_at: string
    end_at: string
}

export interface ScheduleTenant {
    id: number
    name: string
    timezone: string
    currency: string
}

export interface ScheduleResponse {
    tenant: ScheduleTenant

    filters: ScheduleFilters

    business_hours: StudioBusinessHour[]

    closures: StudioClosure[]

    dentists: CalendarDentist[]

    availabilities: ProfessionalAvailability[]

    time_off: ProfessionalTimeOff[]

    rooms: CalendarRoom[]

    room_blocks: RoomBlock[]
}

export interface BusinessHourPayload {
    day_of_week: number
    start_time: string
    end_time: string
    effective_from?: string | null
    effective_until?: string | null
}

export interface AvailabilityPayload {
    dentist_id?: number | null
    day_of_week: number
    start_time: string
    end_time: string
    effective_from?: string | null
    effective_until?: string | null
}

export interface ClosurePayload {
    title: string
    type: StudioClosureType
    start_at: string
    end_at: string
    reason?: string | null
}

export interface TimeOffPayload {
    dentist_id?: number | null
    start_at: string
    end_at: string
    type: TimeOffType
    reason?: string | null
}

export interface TimeOffReviewPayload {
    decision: 'approved' | 'rejected'
}

export interface RoomBlockPayload {
    room_id: number
    start_at: string
    end_at: string
    type: RoomBlockType
    reason?: string | null
}

export interface RoomBlockUpdatePayload {
    start_at: string
    end_at: string
    type: RoomBlockType
    reason?: string | null
}

export interface ScheduleMutationResponse {
    message: string
    [key: string]: unknown
}