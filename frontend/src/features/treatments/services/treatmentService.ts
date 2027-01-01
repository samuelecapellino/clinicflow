import api from '../../../services/api'

import type {
    TreatmentCategory,
    TreatmentCategoryPayload,
    TreatmentFilters,
    TreatmentPagination,
    TreatmentCatalogItem,
    TreatmentPayload,
} from '../types/treatment'

interface TreatmentListResponse {
    treatments: TreatmentPagination
}

interface TreatmentMutationResponse {
    message: string
    treatment: TreatmentCatalogItem
}

interface TreatmentCategoryListResponse {
    categories: TreatmentCategory[]
}

interface TreatmentCategoryMutationResponse {
    message: string
    category: TreatmentCategory
}

export async function getTreatments(
    filters: TreatmentFilters = {},
): Promise<TreatmentPagination> {
    const response = await api.get<TreatmentListResponse>(
        '/api/treatments',
        {
            params: filters,
        },
    )

    return response.data.treatments
}

export async function getTreatmentCategories(): Promise<TreatmentCategory[]> {
    const response = await api.get<TreatmentCategoryListResponse>(
        '/api/treatment-categories',
    )

    return response.data.categories
}

export async function createTreatment(
    payload: TreatmentPayload,
): Promise<TreatmentCatalogItem> {
    const response = await api.post<TreatmentMutationResponse>(
        '/api/treatments',
        payload,
    )

    return response.data.treatment
}

export async function updateTreatment(
    treatmentId: number,
    payload: TreatmentPayload,
): Promise<TreatmentCatalogItem> {
    const response = await api.put<TreatmentMutationResponse>(
        `/api/treatments/${treatmentId}`,
        payload,
    )

    return response.data.treatment
}

export async function setTreatmentActive(
    treatmentId: number,
    isActive: boolean,
): Promise<TreatmentCatalogItem> {
    const response = await api.patch<TreatmentMutationResponse>(
        `/api/treatments/${treatmentId}/status`,
        {
            is_active: isActive,
        },
    )

    return response.data.treatment
}

export async function createTreatmentCategory(
    payload: TreatmentCategoryPayload,
): Promise<TreatmentCategory> {
    const response = await api.post<TreatmentCategoryMutationResponse>(
        '/api/treatment-categories',
        payload,
    )

    return response.data.category
}

export async function updateTreatmentCategory(
    categoryId: number,
    payload: TreatmentCategoryPayload,
): Promise<TreatmentCategory> {
    const response = await api.put<TreatmentCategoryMutationResponse>(
        `/api/treatment-categories/${categoryId}`,
        payload,
    )

    return response.data.category
}

export async function setTreatmentCategoryActive(
    categoryId: number,
    isActive: boolean,
): Promise<TreatmentCategory> {
    const response = await api.patch<TreatmentCategoryMutationResponse>(
        `/api/treatment-categories/${categoryId}/status`,
        {
            is_active: isActive,
        },
    )

    return response.data.category
}