import type { InvoiceStatus } from '../../invoices/types/invoice'

export type PaymentStatus =
    | 'pending'
    | 'completed'
    | 'failed'
    | 'refunded'
    | 'partially_refunded'

export type PaymentStatusFilter = PaymentStatus | 'all'

export type PaymentMethod =
    | 'cash'
    | 'card'
    | 'bank_transfer'
    | 'online'
    | 'other'

export type PaymentMethodFilter = PaymentMethod | 'all'

export interface PaymentPatient {
    id: number
    patient_number: string
    first_name: string
    last_name: string
}

export interface PaymentInvoiceReference {
    id: number
    invoice_number: string
    status: InvoiceStatus
    issue_date: string | null
    due_date: string | null
    total: string | number
    amount_paid: string | number
    currency: string
    patient: PaymentPatient | null
}

export interface PaymentRefund {
    id: number
    refund_reference: string | null
    amount: string | number
    currency: string
    method: PaymentMethod
    status: 'pending' | 'completed' | 'failed'
    refunded_at: string | null
    reason: string
    notes: string | null
    created_by: number | null
    creator_name: string | null
    created_at: string | null
}

export interface PaymentSummary {
    id: number
    invoice_id: number
    payment_reference: string | null
    amount: string | number
    amount_refunded: string | number
    amount_net: string | number
    amount_refundable: string | number
    currency: string
    method: PaymentMethod
    status: PaymentStatus
    paid_at: string | null
    notes: string | null
    refunds_count: number
    receiver_name: string | null
    invoice: PaymentInvoiceReference | null
    created_at: string | null
}

export interface PaymentDetail extends PaymentSummary {
    receiver_id: number | null
    refunds: PaymentRefund[]
}

export interface PaymentPagination {
    data: PaymentSummary[]
    current_page: number
    last_page: number
    per_page: number
    total: number
    from: number | null
    to: number | null
}

export interface PaymentFilters {
    search?: string
    status?: PaymentStatusFilter
    method?: PaymentMethodFilter
    invoice_id?: number
    from_date?: string
    to_date?: string
    per_page?: number
    page?: number
}

export interface PaymentInvoiceOption {
    id: number
    invoice_number: string
    status: InvoiceStatus
    issue_date: string | null
    due_date: string | null
    currency: string
    total: string | number
    amount_paid: string | number
    amount_due: string | number
    amount_available: string | number
    patient: PaymentPatient | null
}

export interface PaymentOptions {
    invoices: PaymentInvoiceOption[]
}

export interface PaymentPayload {
    invoice_id: number
    amount: string
    method: PaymentMethod
    status?: 'pending' | 'completed'
    payment_reference?: string | null
    paid_at?: string | null
    notes?: string | null
}

export interface PaymentStatusPayload {
    status: 'completed' | 'failed'
}

export interface PaymentRefundPayload {
    amount: string
    method?: PaymentMethod | null
    status?: 'pending' | 'completed'
    refund_reference?: string | null
    refunded_at?: string | null
    reason: string
    notes?: string | null
}

export interface PaymentRefundStatusPayload {
    status: 'completed' | 'failed'
}
