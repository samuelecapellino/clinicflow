export type TreatmentStatusFilter = 'active' | 'inactive' | 'all'

export interface TreatmentCategory {
    id: number
    name: string
    slug: string
    description: string | null
    is_active: boolean
    treatments_count: number
}

export interface TreatmentCatalogItem {
    id: number
    category_id: number | null
    category_name: string | null
    code: string
    name: string
    description: string | null
    duration_minutes: number
    price: string | number
    is_active: boolean
    created_at: string | null
    updated_at: string | null
}

export interface TreatmentPagination {
    data: TreatmentCatalogItem[]
    current_page: number
    last_page: number
    per_page: number
    total: number
    from: number | null
    to: number | null
}

export interface TreatmentFilters {
    search?: string
    category_id?: number
    status?: TreatmentStatusFilter
    per_page?: number
    page?: number
}

export interface TreatmentPayload {
    category_id: number | null
    code: string
    name: string
    description: string | null
    duration_minutes: number
    price: number
}

export interface TreatmentCategoryPayload {
    name: string
    description: string | null
}