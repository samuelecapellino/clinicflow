export type InvoiceStatus =
    | 'draft'
    | 'issued'
    | 'partially_paid'
    | 'paid'
    | 'overdue'
    | 'void'

export type InvoiceStatusFilter = InvoiceStatus | 'all'

export interface InvoicePatient {
    id: number
    patient_number: string
    first_name: string
    last_name: string
}

export interface InvoiceQuoteReference {
    id: number
    quote_number: string
}

export interface InvoiceSummary {
    id: number
    invoice_number: string
    status: InvoiceStatus
    issue_date: string | null
    due_date: string | null
    currency: string
    subtotal: string | number
    discount_total: string | number
    tax_total: string | number
    total: string | number
    amount_paid: string | number
    amount_due: string | number
    items_count: number
    patient: InvoicePatient | null
    quote: InvoiceQuoteReference | null
    issued_at: string | null
    created_at: string | null
}

export interface InvoiceItem {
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

export interface InvoiceDetail extends InvoiceSummary {
    notes: string | null
    created_by: number | null
    creator_name: string | null
    voided_at: string | null
    void_reason: string | null
    items: InvoiceItem[]
}

export interface InvoicePagination {
    data: InvoiceSummary[]
    current_page: number
    last_page: number
    per_page: number
    total: number
    from: number | null
    to: number | null
}

export interface InvoiceFilters {
    search?: string
    status?: InvoiceStatusFilter
    patient_id?: number
    from_date?: string
    to_date?: string
    per_page?: number
    page?: number
}

export interface InvoiceQuoteOption {
    id: number
    quote_number: string
    issue_date: string | null
    valid_until: string | null
    subtotal: string | number
    discount_total: string | number
    tax_total: string | number
    total: string | number
    patient: InvoicePatient | null
}

export interface InvoiceOptions {
    quotes: InvoiceQuoteOption[]
    currency: string
}

export interface InvoicePayload {
    quote_id: number
    issue_date: string
    due_date: string | null
    notes: string | null
}

export interface InvoiceUpdatePayload {
    issue_date: string
    due_date: string | null
    notes: string | null
}

export interface InvoiceVoidPayload {
    reason: string
}