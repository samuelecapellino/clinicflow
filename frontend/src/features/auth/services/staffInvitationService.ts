import api, { initializeCsrfCookie } from '../../../services/api'

export interface AcceptStaffInvitationPayload {
    token: string
    password: string
    password_confirmation: string
}

export interface StaffInvitationAcceptanceResponse {
    message: string
    user: {
        id: number
        name: string
        email: string
    }
}

/**
 * Accept an invitation and create a new user account.
 */
export async function acceptStaffInvitation(
    payload: AcceptStaffInvitationPayload,
): Promise<StaffInvitationAcceptanceResponse> {
    await initializeCsrfCookie()

    const response = await api.post<StaffInvitationAcceptanceResponse>(
        '/api/staff/invitations/accept',
        payload,
    )

    return response.data
}

/**
 * Accept an invitation using an existing authenticated account.
 */
export async function acceptStaffInvitationForAuthenticatedUser(
    token: string,
): Promise<StaffInvitationAcceptanceResponse> {
    await initializeCsrfCookie()

    const response = await api.post<StaffInvitationAcceptanceResponse>(
        '/api/staff/invitations/accept-authenticated',
        { token },
    )

    return response.data
}