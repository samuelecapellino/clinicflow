import api from '../../../services/api'

import type {
    InvoiceDetail,
    InvoiceFilters,
    InvoiceOptions,
    InvoicePagination,
    InvoicePayload,
    InvoiceUpdatePayload,
    InvoiceVoidPayload,
} from '../types/invoice'

interface InvoiceListResponse {
    invoices: InvoicePagination
}

interface InvoiceDetailResponse {
    invoice: InvoiceDetail
}

interface InvoiceOptionsResponse {
    options: InvoiceOptions
}

interface InvoiceMutationResponse {
    message: string
    invoice: InvoiceDetail
}

export async function getInvoices(
    filters: InvoiceFilters = {},
): Promise<InvoicePagination> {
    const response = await api.get<InvoiceListResponse>(
        '/api/invoices',
        {
            params: filters,
        },
    )

    return response.data.invoices
}

export async function getInvoice(
    invoiceId: number,
): Promise<InvoiceDetail> {
    const response = await api.get<InvoiceDetailResponse>(
        `/api/invoices/${invoiceId}`,
    )

    return response.data.invoice
}

export async function getInvoiceOptions(
    search?: string,
): Promise<InvoiceOptions> {
    const response = await api.get<InvoiceOptionsResponse>(
        '/api/invoices/options',
        {
            params: search?.trim()
                ? { search: search.trim() }
                : undefined,
        },
    )

    return response.data.options
}

export async function createInvoice(
    payload: InvoicePayload,
): Promise<InvoiceDetail> {
    const response = await api.post<InvoiceMutationResponse>(
        '/api/invoices',
        payload,
    )

    return response.data.invoice
}

export async function updateInvoice(
    invoiceId: number,
    payload: InvoiceUpdatePayload,
): Promise<InvoiceDetail> {
    const response = await api.put<InvoiceMutationResponse>(
        `/api/invoices/${invoiceId}`,
        payload,
    )

    return response.data.invoice
}

export async function issueInvoice(
    invoiceId: number,
): Promise<InvoiceDetail> {
    const response = await api.post<InvoiceMutationResponse>(
        `/api/invoices/${invoiceId}/issue`,
    )

    return response.data.invoice
}

export async function voidInvoice(
    invoiceId: number,
    payload: InvoiceVoidPayload,
): Promise<InvoiceDetail> {
    const response = await api.patch<InvoiceMutationResponse>(
        `/api/invoices/${invoiceId}/void`,
        payload,
    )

    return response.data.invoice
}