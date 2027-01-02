export type NotificationStatus = 'all' | 'read' | 'unread'

export type NotificationType =
    | 'appointment'
    | 'payment'
    | 'staff'

export interface Notification {
    id: string
    tenant_id: number
    user_id: number | null
    type: string
    event_key: string | null
    title: string
    message: string | null
    data: Record<string, unknown> | null
    read_at: string | null
    expires_at: string | null
    created_at: string
    updated_at: string
}

export interface NotificationFilters {
    search?: string
    type?: string
    status?: NotificationStatus
    per_page?: number
    page?: number
}

export interface PaginatedNotificationsResponse {
    current_page: number
    data: Notification[]
    from: number | null
    last_page: number
    per_page: number
    to: number | null
    total: number
    first_page_url?: string | null
    last_page_url?: string | null
    next_page_url?: string | null
    prev_page_url?: string | null
}

export interface NotificationMutationResponse {
    message: string
    notification: Notification
}

export interface NotificationCountResponse {
    unread_count: number
}

export interface MarkAllNotificationsResponse {
    message: string
    updated_count: number
}