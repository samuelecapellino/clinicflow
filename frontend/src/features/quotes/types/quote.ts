export type QuoteStatus =
    | 'draft'
    | 'sent'
    | 'accepted'
    | 'rejected'
    | 'expired'
    | 'cancelled'

export type QuoteStatusFilter = QuoteStatus | 'all'

export interface QuotePatient {
    id: number
    patient_number: string
    first_name: string
    last_name: string
}

export interface QuoteSummary {
    id: number
    quote_number: string
    status: QuoteStatus
    issue_date: string | null
    valid_until: string | null
    subtotal: string | number
    discount_total: string | number
    tax_total: string | number
    total: string | number
    items_count: number
    patient: QuotePatient | null
    created_at: string | null
}

export interface QuoteItem {
    id: number
    treatment_id: number | null
    treatment_code: string | null
    description: string
    quantity: number
    unit_price: string | number
    discount_amount: string | number
    tax_rate: string | number
    line_total: string | number
    position: number
}

export interface QuoteDetail extends QuoteSummary {
    notes: string | null
    created_by: number | null
    creator_name: string | null
    items: QuoteItem[]
}

export interface QuotePagination {
    data: QuoteSummary[]
    current_page: number
    last_page: number
    per_page: number
    total: number
    from: number | null
    to: number | null
}

export interface QuoteFilters {
    search?: string
    status?: QuoteStatusFilter
    patient_id?: number
    per_page?: number
    page?: number
}

export interface QuoteTreatmentOption {
    id: number
    code: string
    name: string
    description: string | null
    duration_minutes: number
    price: string | number
}

export interface QuoteOptions {
    patients: QuotePatient[]
    treatments: QuoteTreatmentOption[]
}

export interface QuoteItemPayload {
    treatment_id?: number | null
    description?: string | null
    quantity: number
    unit_price?: string | number
    discount_amount?: string | number
    tax_rate?: string | number
}

export interface QuotePayload {
    patient_id: number
    issue_date: string
    valid_until: string | null
    notes: string | null
    items: QuoteItemPayload[]
}

export interface QuoteStatusPayload {
    status: Exclude<QuoteStatus, 'draft'>
}