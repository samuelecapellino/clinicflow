export type TreatmentPlanStatus =
    | 'draft'
    | 'proposed'
    | 'approved'
    | 'in_progress'
    | 'completed'
    | 'cancelled'
    | 'on_hold'

export interface TreatmentPlanItem {
    id: number
    position: number
    treatment_id: number
    catalog_code: string | null
    name: string
    description: string | null
    dentist_id: number | null
    dentist_name: string | null
    quantity: number
    duration_minutes: number
    unit_price: string
    total_price: string
    status: 'planned' | 'approved' | 'in_progress' | 'completed' | 'cancelled' | 'on_hold'
    planned_date: string | null
    clinical_notes: string | null
}

export interface TreatmentPlan {
    id: number
    patient_id: number
    dentist_id: number | null
    dentist_name: string | null
    plan_number: string
    title: string
    status: TreatmentPlanStatus
    notes: string | null
    proposed_at: string | null
    approved_at: string | null
    started_at: string | null
    completed_at: string | null
    created_by: number | null
    creator_name: string | null
    items: TreatmentPlanItem[]
    created_at: string | null
    updated_at: string | null
}

export interface TreatmentPlanItemPayload {
    treatment_id: number
    quantity: number
    planned_date: string | null
    description: string | null
    clinical_notes: string | null
}

export interface TreatmentPlanPayload {
    title: string
    dentist_id: number | null
    notes: string | null
    items: TreatmentPlanItemPayload[]
}

export interface TreatmentPlanUpdatePayload {
    title?: string
    notes?: string | null
    status?: TreatmentPlanStatus
}

export interface TreatmentPlanPagination {
    data: TreatmentPlan[]
    current_page: number
    last_page: number
    per_page: number
    total: number
}