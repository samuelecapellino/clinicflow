import api from '../../../services/api'

import type {
    PatientDirectoryResponse,
    PatientDetailsResponse,
    PatientFilters,
    PatientPayload,
    PatientMutationResponse,
} from '../types/patient'

export async function getPatients(
    filters: PatientFilters = {},
): Promise<PatientDirectoryResponse> {
    const response = await api.get<PatientDirectoryResponse>(
        '/api/patients',
        { params: filters },
    )

    return response.data
}

export async function getPatient(
    patientId: number,
): Promise<PatientDetailsResponse> {
    const response = await api.get<PatientDetailsResponse>(
        `/api/patients/${patientId}`,
    )

    return response.data
}

export async function createPatient(
    payload: PatientPayload,
): Promise<PatientMutationResponse> {
    const response = await api.post<PatientMutationResponse>(
        '/api/patients',
        payload,
    )

    return response.data
}

export async function updatePatient(
    patientId: number,
    payload: PatientPayload,
): Promise<PatientMutationResponse> {
    const response = await api.put<PatientMutationResponse>(
        `/api/patients/${patientId}`,
        payload,
    )

    return response.data
}

export async function archivePatient(
    patientId: number,
): Promise<PatientMutationResponse> {
    const response = await api.delete<PatientMutationResponse>(
        `/api/patients/${patientId}`,
    )

    return response.data
}

export async function restorePatient(
    patientId: number,
): Promise<PatientMutationResponse> {
    const response = await api.post<PatientMutationResponse>(
        `/api/patients/${patientId}/restore`,
    )

    return response.data
}
