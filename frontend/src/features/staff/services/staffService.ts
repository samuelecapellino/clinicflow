
import api from '../../../services/api'

import type {
    PaginationResponse,
    StaffFilters,
    StaffInvitation,
    StaffInvitationDirectoryResponse,
    StaffInvitationFilters,
    StaffInvitationPayload,
    StaffInvitationResponse,
    StaffMember,
    StaffPayload,
    StaffRolesResponse,
    StaffStatus,
    StaffStatusResponse,
} from '../types/staff'

export async function getStaff(
    filters: StaffFilters = {},
): Promise<PaginationResponse<StaffMember>> {
    const response = await api.get<PaginationResponse<StaffMember>>(
        '/api/staff',
        { params: filters },
    )

    return response.data
}

export async function getStaffRoles(): Promise<StaffRolesResponse> {
    const response = await api.get<StaffRolesResponse>(
        '/api/staff/roles',
    )

    return response.data
}

export async function getStaffMember(
    staffId: number,
): Promise<{ staff: StaffMember }> {
    const response = await api.get<{ staff: StaffMember }>(
        `/api/staff/${staffId}`,
    )

    return response.data
}

export async function updateStaff(
    staffId: number,
    payload: StaffPayload,
): Promise<{ staff: StaffMember }> {
    const response = await api.put<{ staff: StaffMember }>(
        `/api/staff/${staffId}`,
        payload,
    )

    return response.data
}

export async function updateStaffStatus(
    staffId: number,
    status: StaffStatus,
): Promise<StaffStatusResponse> {
    const response = await api.patch<StaffStatusResponse>(
        `/api/staff/${staffId}/status`,
        { status },
    )

    return response.data
}

export async function getStaffInvitations(
    filters: StaffInvitationFilters = {},
): Promise<StaffInvitationDirectoryResponse> {
    const response = await api.get<StaffInvitationDirectoryResponse>(
        '/api/staff/invitations',
        { params: filters },
    )

    return response.data
}

export async function createStaffInvitation(
    payload: StaffInvitationPayload,
): Promise<StaffInvitationResponse> {
    const response = await api.post<StaffInvitationResponse>(
        '/api/staff/invitations',
        payload,
    )

    return response.data
}

export async function revokeStaffInvitation(
    invitationId: number,
): Promise<{
    message: string
    invitation: StaffInvitation
}> {
    const response = await api.delete<{
        message: string
        invitation: StaffInvitation
    }>(
        `/api/staff/invitations/${invitationId}`,
    )

    return response.data
}
