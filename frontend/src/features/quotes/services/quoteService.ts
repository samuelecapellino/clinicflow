import api from '../../../services/api'

import type {
    QuoteDetail,
    QuoteFilters,
    QuoteOptions,
    QuotePagination,
    QuotePayload,
    QuoteStatusPayload,
} from '../types/quote'

interface QuoteListResponse {
    quotes: QuotePagination
}

interface QuoteDetailResponse {
    quote: QuoteDetail
}

interface QuoteOptionsResponse {
    options: QuoteOptions
}

interface QuoteMutationResponse {
    message: string
    quote: QuoteDetail
}

export async function getQuotes(
    filters: QuoteFilters = {},
): Promise<QuotePagination> {
    const response = await api.get<QuoteListResponse>(
        '/api/quotes',
        {
            params: filters,
        },
    )

    return response.data.quotes
}

export async function getQuote(
    quoteId: number,
): Promise<QuoteDetail> {
    const response = await api.get<QuoteDetailResponse>(
        `/api/quotes/${quoteId}`,
    )

    return response.data.quote
}

export async function getQuoteOptions(
    search?: string,
): Promise<QuoteOptions> {
    const response = await api.get<QuoteOptionsResponse>(
        '/api/quotes/options',
        {
            params: search?.trim()
                ? { search: search.trim() }
                : undefined,
        },
    )

    return response.data.options
}

export async function createQuote(
    payload: QuotePayload,
): Promise<QuoteDetail> {
    const response = await api.post<QuoteMutationResponse>(
        '/api/quotes',
        payload,
    )

    return response.data.quote
}

export async function updateQuote(
    quoteId: number,
    payload: QuotePayload,
): Promise<QuoteDetail> {
    const response = await api.put<QuoteMutationResponse>(
        `/api/quotes/${quoteId}`,
        payload,
    )

    return response.data.quote
}

export async function updateQuoteStatus(
    quoteId: number,
    payload: QuoteStatusPayload,
): Promise<QuoteDetail> {
    const response = await api.patch<QuoteMutationResponse>(
        `/api/quotes/${quoteId}/status`,
        payload,
    )

    return response.data.quote
}