import api from '../../../services/api'

import type {
    MarkAllNotificationsResponse,
    NotificationCountResponse,
    NotificationFilters,
    NotificationMutationResponse,
    PaginatedNotificationsResponse,
} from '../types/notification'

// ============================================
// NOTIFICATIONS DIRECTORY
// ============================================

export async function getNotifications(
    filters: NotificationFilters = {},
): Promise<PaginatedNotificationsResponse> {
    const response = await api.get<PaginatedNotificationsResponse>(
        '/api/notifications',
        {
            params: filters,
        },
    )

    return response.data
}

// ============================================
// UNREAD COUNT
// ============================================

export async function getUnreadNotificationCount(): Promise<NotificationCountResponse> {
    const response = await api.get<NotificationCountResponse>(
        '/api/notifications/unread-count',
    )

    return response.data
}

// ============================================
// READ / UNREAD
// ============================================

export async function markNotificationAsRead(
    notificationId: string,
): Promise<NotificationMutationResponse> {
    const response = await api.patch<NotificationMutationResponse>(
        `/api/notifications/${notificationId}/read`,
    )

    return response.data
}

export async function markNotificationAsUnread(
    notificationId: string,
): Promise<NotificationMutationResponse> {
    const response = await api.patch<NotificationMutationResponse>(
        `/api/notifications/${notificationId}/unread`,
    )

    return response.data
}

export async function markAllNotificationsAsRead(): Promise<MarkAllNotificationsResponse> {
    const response = await api.patch<MarkAllNotificationsResponse>(
        '/api/notifications/read-all',
    )

    return response.data
}

// ============================================
// DELETE
// ============================================

export async function deleteNotification(
    notificationId: string,
): Promise<{ message: string }> {
    const response = await api.delete<{ message: string }>(
        `/api/notifications/${notificationId}`,
    )

    return response.data
}