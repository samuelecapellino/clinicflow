import api from '../../../services/api'

import type {
    PaymentDetail,
    PaymentFilters,
    PaymentOptions,
    PaymentPagination,
    PaymentPayload,
    PaymentRefundPayload,
    PaymentRefundStatusPayload,
    PaymentStatusPayload,
} from '../types/payment'

interface PaymentListResponse {
    payments: PaymentPagination
}

interface PaymentDetailResponse {
    payment: PaymentDetail
}

interface PaymentOptionsResponse {
    options: PaymentOptions
}

interface PaymentMutationResponse {
    message: string
    payment: PaymentDetail
}

/**
 * Return the paginated payment directory.
 */
export async function getPayments(
    filters: PaymentFilters = {},
): Promise<PaymentPagination> {
    const response = await api.get<PaymentListResponse>(
        '/api/payments',
        {
            params: filters,
        },
    )

    return response.data.payments
}

/**
 * Return invoices available for payment registration.
 */
export async function getPaymentInvoiceOptions(
    search?: string,
): Promise<PaymentOptions> {
    const response = await api.get<PaymentOptionsResponse>(
        '/api/payments/invoice-options',
        {
            params: search?.trim()
                ? { search: search.trim() }
                : undefined,
        },
    )

    return response.data.options
}

/**
 * Return a payment and its refund history.
 */
export async function getPayment(
    paymentId: number,
): Promise<PaymentDetail> {
    const response = await api.get<PaymentDetailResponse>(
        `/api/payments/${paymentId}`,
    )

    return response.data.payment
}

/**
 * Register a new payment.
 */
export async function createPayment(
    payload: PaymentPayload,
): Promise<PaymentDetail> {
    const response = await api.post<PaymentMutationResponse>(
        '/api/payments',
        payload,
    )

    return response.data.payment
}

/**
 * Complete or fail a pending payment.
 */
export async function updatePaymentStatus(
    paymentId: number,
    payload: PaymentStatusPayload,
): Promise<PaymentDetail> {
    const response = await api.patch<PaymentMutationResponse>(
        `/api/payments/${paymentId}/status`,
        payload,
    )

    return response.data.payment
}

/**
 * Register a refund against a payment.
 */
export async function createPaymentRefund(
    paymentId: number,
    payload: PaymentRefundPayload,
): Promise<PaymentDetail> {
    const response = await api.post<PaymentMutationResponse>(
        `/api/payments/${paymentId}/refunds`,
        payload,
    )

    return response.data.payment
}

/**
 * Complete or fail a pending refund.
 */
export async function updatePaymentRefundStatus(
    paymentId: number,
    refundId: number,
    payload: PaymentRefundStatusPayload,
): Promise<PaymentDetail> {
    const response = await api.patch<PaymentMutationResponse>(
        `/api/payments/${paymentId}/refunds/${refundId}/status`,
        payload,
    )

    return response.data.payment
}
