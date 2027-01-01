export type InventoryStatus = 'active' | 'inactive'

export type StockStatus =
    | 'all'
    | 'in_stock'
    | 'low_stock'
    | 'out_of_stock'

export type ExpiryFilter =
    | 'all'
    | 'expired'
    | 'expiring'
    | 'no_expiry'

export type StockMovementType =
    | 'purchase'
    | 'usage'
    | 'return'
    | 'adjustment_in'
    | 'adjustment_out'
    | 'initial_stock'

export interface InventoryCategory {
    id: number
    tenant_id: number
    name: string
    description: string | null
    is_active: boolean
    items_count?: number
    active_items_count?: number
    created_at?: string
    updated_at?: string
}

export interface InventoryCategoryPayload {
    name: string
    description: string | null
}

export interface InventoryCategoryMutationResponse {
    message: string
    category: InventoryCategory
}

export interface InventoryItemCategory {
    id: number
    name: string
}

export interface InventoryItem {
    id: number
    tenant_id: number
    category_id: number | null
    code: string
    name: string
    description: string | null
    unit: string
    current_stock: number | string
    minimum_stock: number | string
    unit_cost: number | string
    supplier_name: string | null
    supplier_reference: string | null
    expiration_date: string | null
    batch_number: string | null
    is_active: boolean
    category: InventoryItemCategory | null
    movements_count?: number
    movements?: StockMovement[]
    created_at?: string
    updated_at?: string
}

export interface InventoryItemPayload {
    category_id: number | null
    code: string
    name: string
    description: string | null
    unit: string
    minimum_stock: number
    unit_cost: number
    supplier_name: string | null
    supplier_reference: string | null
    expiration_date: string | null
    batch_number: string | null
    initial_stock?: number
}

export interface InventoryItemMutationResponse {
    message: string
    item: InventoryItem
}

export interface StockMovement {
    id: number
    tenant_id: number
    inventory_item_id: number
    type: StockMovementType
    quantity: number | string
    unit_cost: number | string | null
    reference: string | null
    notes: string | null
    occurred_at: string
    created_by: number | null
    inventory_item: {
        id: number
        tenant_id: number
        code: string
        name: string
        unit: string
        current_stock?: number | string
    } | null
    creator: {
        id: number
        name: string
    } | null
    created_at: string
    updated_at: string
}

export type NewStockMovementType = Exclude<
    StockMovementType,
    'initial_stock'
>

export interface StockMovementPayload {
    type: NewStockMovementType
    quantity: number
    unit_cost: number | null
    reference: string | null
    notes: string | null
    occurred_at: string | null
}

export interface StockMovementMutationResponse {
    message: string
    movement: StockMovement
}

export interface InventorySummary {
    total_items: number
    low_stock_items: number
    out_of_stock_items: number
    expiring_soon_items: number
    expired_items: number
    inventory_value: number | string
}

export interface PaginatedInventoryResponse<T> {
    current_page: number
    data: T[]
    from: number | null
    last_page: number
    per_page: number
    to: number | null
    total: number
}

export interface InventoryDirectoryFilters {
    search?: string
    category_id?: number
    status?: InventoryStatus | 'all'
    stock_status?: StockStatus
    expiry?: ExpiryFilter
    type?: StockMovementType
    inventory_item_id?: number
    from?: string
    to?: string
    per_page?: number
    page?: number
}