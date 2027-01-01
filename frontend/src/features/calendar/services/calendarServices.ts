import api from '../../../services/api'

import type {
    CalendarFilters,
    CalendarResponse,
    PatientSearchResult,
    CreateAppointmentPayload,
    UpdateAppointmentPayload,
    AppointmentMutationResponse,
    AppointmentStatus,
} from '../types/calendar'

/**
 * Load calendar events and supporting resources.
 */
export async function getCalendar(
    filters: CalendarFilters,
): Promise<CalendarResponse> {
    const response = await api.get<CalendarResponse>(
        '/api/calendar',
        {
            params: {
                from: filters.from,
                to: filters.to,
                dentist_id: filters.dentist_id ?? undefined,
                room_id: filters.room_id ?? undefined,
                treatment_id: filters.treatment_id ?? undefined,
                status: filters.status ?? undefined,
            },
        },
    )

    return response.data
}

/**
 * Search active patients belonging to the current tenant.
 */
export async function searchPatients(
    search: string,
): Promise<PatientSearchResult[]> {
    const response = await api.get<{
        patients: PatientSearchResult[]
    }>('/api/calendar/patients', {
        params: { search },
    })

    return response.data.patients
}

/**
 * Create a new appointment.
 */
export async function createAppointment(
    payload: CreateAppointmentPayload,
): Promise<AppointmentMutationResponse> {
    const response = await api.post<AppointmentMutationResponse>(
        '/api/appointments',
        payload,
    )

    return response.data
}

/**
 * Reschedule or update an existing appointment.
 */
export async function updateAppointment(
    appointmentId: number,
    payload: UpdateAppointmentPayload,
): Promise<AppointmentMutationResponse> {
    const response = await api.put<AppointmentMutationResponse>(
        `/api/appointments/${appointmentId}`,
        payload,
    )

    return response.data
}

/**
 * Update the operational status of an appointment.
 */
export async function updateAppointmentStatus(
    appointmentId: number,
    status: AppointmentStatus,
): Promise<AppointmentMutationResponse> {
    const response = await api.patch<AppointmentMutationResponse>(
        `/api/appointments/${appointmentId}/status`,
        { status },
    )

    return response.data
}

/**
 * Cancel an appointment without deleting its historical record.
 */
export async function cancelAppointment(
    appointmentId: number,
    cancellationReason?: string,
): Promise<AppointmentMutationResponse> {
    const response = await api.delete<AppointmentMutationResponse>(
        `/api/appointments/${appointmentId}`,
        {
            data: {
                cancellation_reason: cancellationReason ?? null,
            },
        },
    )

    return response.data
}
