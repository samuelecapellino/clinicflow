import api from '../../../services/api'

import type {
    InventoryCategory,
    InventoryCategoryMutationResponse,
    InventoryCategoryPayload,
    InventoryDirectoryFilters,
    InventoryItem,
    InventoryItemMutationResponse,
    InventoryItemPayload,
    InventorySummary,
    PaginatedInventoryResponse,
    StockMovement,
    StockMovementMutationResponse,
    StockMovementPayload,
} from '../types/inventory'

// ============================================
// INVENTORY SUMMARY
// ============================================

export async function getInventorySummary(): Promise<{
    summary: InventorySummary
}> {
    const response = await api.get<{ summary: InventorySummary }>(
        '/api/inventory/summary',
    )

    return response.data
}

// ============================================
// INVENTORY CATEGORIES
// ============================================

export async function getInventoryCategories(): Promise<{
    categories: InventoryCategory[]
}> {
    const response = await api.get<{ categories: InventoryCategory[] }>(
        '/api/inventory/categories',
    )

    return response.data
}

export async function createInventoryCategory(
    payload: InventoryCategoryPayload,
): Promise<InventoryCategoryMutationResponse> {
    const response = await api.post<InventoryCategoryMutationResponse>(
        '/api/inventory/categories',
        payload,
    )

    return response.data
}

export async function updateInventoryCategory(
    categoryId: number,
    payload: Partial<InventoryCategoryPayload>,
): Promise<InventoryCategoryMutationResponse> {
    const response = await api.put<InventoryCategoryMutationResponse>(
        `/api/inventory/categories/${categoryId}`,
        payload,
    )

    return response.data
}

export async function updateInventoryCategoryStatus(
    categoryId: number,
    isActive: boolean,
): Promise<InventoryCategoryMutationResponse> {
    const response = await api.patch<InventoryCategoryMutationResponse>(
        `/api/inventory/categories/${categoryId}/status`,
        { is_active: isActive },
    )

    return response.data
}

// ============================================
// INVENTORY ITEMS
// ============================================

export async function getInventoryItems(
    filters: InventoryDirectoryFilters = {},
): Promise<PaginatedInventoryResponse<InventoryItem>> {
    const response = await api.get<
        PaginatedInventoryResponse<InventoryItem>
    >(
        '/api/inventory/items',
        { params: filters },
    )

    return response.data
}

export async function getInventoryItem(
    itemId: number,
): Promise<{ item: InventoryItem }> {
    const response = await api.get<{ item: InventoryItem }>(
        `/api/inventory/items/${itemId}`,
    )

    return response.data
}

export async function createInventoryItem(
    payload: InventoryItemPayload,
): Promise<InventoryItemMutationResponse> {
    const response = await api.post<InventoryItemMutationResponse>(
        '/api/inventory/items',
        payload,
    )

    return response.data
}

export async function updateInventoryItem(
    itemId: number,
    payload: Partial<InventoryItemPayload>,
): Promise<InventoryItemMutationResponse> {
    const response = await api.put<InventoryItemMutationResponse>(
        `/api/inventory/items/${itemId}`,
        payload,
    )

    return response.data
}

export async function updateInventoryItemStatus(
    itemId: number,
    isActive: boolean,
): Promise<InventoryItemMutationResponse> {
    const response = await api.patch<InventoryItemMutationResponse>(
        `/api/inventory/items/${itemId}/status`,
        { is_active: isActive },
    )

    return response.data
}

// ============================================
// STOCK MOVEMENTS
// ============================================

export async function getStockMovements(
    filters: InventoryDirectoryFilters = {},
): Promise<PaginatedInventoryResponse<StockMovement>> {
    const response = await api.get<
        PaginatedInventoryResponse<StockMovement>
    >(
        '/api/inventory/movements',
        { params: filters },
    )

    return response.data
}

export async function createStockMovement(
    itemId: number,
    payload: StockMovementPayload,
): Promise<StockMovementMutationResponse> {
    const response = await api.post<StockMovementMutationResponse>(
        `/api/inventory/items/${itemId}/movements`,
        payload,
    )

    return response.data
}