import api from '../../../services/api'

import type {
    ScheduleFilters,
    ScheduleResponse,
    ScheduleMutationResponse,
    BusinessHourPayload,
    AvailabilityPayload,
    ClosurePayload,
    TimeOffPayload,
    TimeOffReviewPayload,
    RoomBlockPayload,
    RoomBlockUpdatePayload,
} from '../types/schedule'

/**
 * Load studio schedule, professional availability,
 * time-off requests, closures and room blocks.
 */
export async function getSchedule(
    filters: ScheduleFilters,
): Promise<ScheduleResponse> {
    const response = await api.get<ScheduleResponse>(
        '/api/schedule',
        {
            params: {
                from: filters.from,
                to: filters.to,
                dentist_id: filters.dentist_id ?? undefined,
            },
        },
    )

    return response.data
}

/* ---------------------------------------------------------
 * STUDIO BUSINESS HOURS
 * --------------------------------------------------------- */

export async function createBusinessHour(
    payload: BusinessHourPayload,
): Promise<ScheduleMutationResponse> {
    const response = await api.post<ScheduleMutationResponse>(
        '/api/schedule/business-hours',
        payload,
    )

    return response.data
}

export async function updateBusinessHour(
    id: number,
    payload: BusinessHourPayload,
): Promise<ScheduleMutationResponse> {
    const response = await api.put<ScheduleMutationResponse>(
        `/api/schedule/business-hours/${id}`,
        payload,
    )

    return response.data
}

export async function deactivateBusinessHour(
    id: number,
): Promise<ScheduleMutationResponse> {
    const response = await api.delete<ScheduleMutationResponse>(
        `/api/schedule/business-hours/${id}`,
    )

    return response.data
}

/* ---------------------------------------------------------
 * PROFESSIONAL AVAILABILITY
 * --------------------------------------------------------- */

export async function createAvailability(
    payload: AvailabilityPayload,
): Promise<ScheduleMutationResponse> {
    const response = await api.post<ScheduleMutationResponse>(
        '/api/schedule/availabilities',
        payload,
    )

    return response.data
}

export async function updateAvailability(
    id: number,
    payload: AvailabilityPayload,
): Promise<ScheduleMutationResponse> {
    const response = await api.put<ScheduleMutationResponse>(
        `/api/schedule/availabilities/${id}`,
        payload,
    )

    return response.data
}

export async function deactivateAvailability(
    id: number,
): Promise<ScheduleMutationResponse> {
    const response = await api.delete<ScheduleMutationResponse>(
        `/api/schedule/availabilities/${id}`,
    )

    return response.data
}

/* ---------------------------------------------------------
 * TIME OFF REQUESTS
 * --------------------------------------------------------- */

export async function requestTimeOff(
    payload: TimeOffPayload,
): Promise<ScheduleMutationResponse> {
    const response = await api.post<ScheduleMutationResponse>(
        '/api/schedule/time-off',
        payload,
    )

    return response.data
}

export async function reviewTimeOff(
    id: number,
    payload: TimeOffReviewPayload,
): Promise<ScheduleMutationResponse> {
    const response = await api.patch<ScheduleMutationResponse>(
        `/api/schedule/time-off/${id}/review`,
        payload,
    )

    return response.data
}

/* ---------------------------------------------------------
 * STUDIO CLOSURES AND HOLIDAYS
 * --------------------------------------------------------- */

export async function createClosure(
    payload: ClosurePayload,
): Promise<ScheduleMutationResponse> {
    const response = await api.post<ScheduleMutationResponse>(
        '/api/schedule/closures',
        payload,
    )

    return response.data
}

export async function updateClosure(
    id: number,
    payload: ClosurePayload,
): Promise<ScheduleMutationResponse> {
    const response = await api.put<ScheduleMutationResponse>(
        `/api/schedule/closures/${id}`,
        payload,
    )

    return response.data
}

export async function deactivateClosure(
    id: number,
): Promise<ScheduleMutationResponse> {
    const response = await api.delete<ScheduleMutationResponse>(
        `/api/schedule/closures/${id}`,
    )

    return response.data
}

/* ---------------------------------------------------------
 * ROOM BLOCKS
 * --------------------------------------------------------- */

export async function createRoomBlock(
    payload: RoomBlockPayload,
): Promise<ScheduleMutationResponse> {
    const response = await api.post<ScheduleMutationResponse>(
        '/api/schedule/room-blocks',
        payload,
    )

    return response.data
}

export async function updateRoomBlock(
    id: number,
    payload: RoomBlockUpdatePayload,
): Promise<ScheduleMutationResponse> {
    const response = await api.put<ScheduleMutationResponse>(
        `/api/schedule/room-blocks/${id}`,
        payload,
    )

    return response.data
}

export async function cancelRoomBlock(
    id: number,
): Promise<ScheduleMutationResponse> {
    const response = await api.delete<ScheduleMutationResponse>(
        `/api/schedule/room-blocks/${id}`,
    )

    return response.data
}