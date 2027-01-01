import api from '../../../services/api'

import type {
    TreatmentPlan,
    TreatmentPlanPagination,
    TreatmentPlanPayload,
    TreatmentPlanUpdatePayload,
} from '../types/treatmentPlan'

interface TreatmentPlansResponse {
    plans: TreatmentPlanPagination
}

interface TreatmentPlanResponse {
    plan: TreatmentPlan
}

export async function getTreatmentPlans(
    patientId: number,
): Promise<TreatmentPlanPagination> {
    const response = await api.get<TreatmentPlansResponse>(
        `/api/patients/${patientId}/treatment-plans`,
        {
            params: {
                per_page: 50,
            },
        },
    )

    return response.data.plans
}

export async function getTreatmentPlan(
    patientId: number,
    planId: number,
): Promise<TreatmentPlan> {
    const response = await api.get<TreatmentPlanResponse>(
        `/api/patients/${patientId}/treatment-plans/${planId}`,
    )

    return response.data.plan
}

export async function createTreatmentPlan(
    patientId: number,
    payload: TreatmentPlanPayload,
): Promise<TreatmentPlan> {
    const response = await api.post<TreatmentPlanResponse>(
        `/api/patients/${patientId}/treatment-plans`,
        payload,
    )

    return response.data.plan
}

export async function updateTreatmentPlan(
    patientId: number,
    planId: number,
    payload: TreatmentPlanUpdatePayload,
): Promise<TreatmentPlan> {
    const response = await api.put<TreatmentPlanResponse>(
        `/api/patients/${patientId}/treatment-plans/${planId}`,
        payload,
    )

    return response.data.plan
}