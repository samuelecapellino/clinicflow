<?php

namespace App\Services;

use App\Models\Notification;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class NotificationService
{
    public function index(
        int $tenantId,
        int $userId,
        array $filters
    ): LengthAwarePaginator {
        $query = Notification::query()
            ->where('tenant_id', $tenantId)
            ->where('user_id', $userId)
            ->where(function ($builder) {
                $builder
                    ->whereNull('expires_at')
                    ->orWhere('expires_at', '>', now());
            });

        if (! empty($filters['type'])) {
            $query->where('type', $filters['type']);
        }

        if (($filters['status'] ?? 'all') === 'unread') {
            $query->whereNull('read_at');
        } elseif (($filters['status'] ?? 'all') === 'read') {
            $query->whereNotNull('read_at');
        }

        if (! empty($filters['search'])) {
            $search = trim($filters['search']);

            $query->where(function ($builder) use ($search): void {
                $builder
                    ->where('title', 'like', "%{$search}%")
                    ->orWhere('message', 'like', "%{$search}%");
            });
        }

        return $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate((int) ($filters['per_page'] ?? 20))
            ->withQueryString();
    }

    public function unreadCount(
        int $tenantId,
        int $userId
    ): int {
        return Notification::query()
            ->where('tenant_id', $tenantId)
            ->where('user_id', $userId)
            ->whereNull('read_at')
            ->where(function ($builder) {
                $builder
                    ->whereNull('expires_at')
                    ->orWhere('expires_at', '>', now());
            })
            ->count();
    }

    public function markAsRead(
        int $tenantId,
        int $userId,
        string $notificationId
    ): Notification {
        $notification = $this->findForUser(
            $tenantId,
            $userId,
            $notificationId
        );

        if ($notification->read_at === null) {
            $notification->read_at = now();
            $notification->save();
        }

        return $notification;
    }

    public function markAsUnread(
        int $tenantId,
        int $userId,
        string $notificationId
    ): Notification {
        $notification = $this->findForUser(
            $tenantId,
            $userId,
            $notificationId
        );

        $notification->read_at = null;
        $notification->save();

        return $notification;
    }

    public function markAllAsRead(
        int $tenantId,
        int $userId
    ): int {
        return Notification::query()
            ->where('tenant_id', $tenantId)
            ->where('user_id', $userId)
            ->whereNull('read_at')
            ->where(function ($builder) {
                $builder
                    ->whereNull('expires_at')
                    ->orWhere('expires_at', '>', now());
            })
            ->update([
                'read_at' => now(),
                'updated_at' => now(),
            ]);
    }

    public function delete(
        int $tenantId,
        int $userId,
        string $notificationId
    ): void {
        $notification = $this->findForUser(
            $tenantId,
            $userId,
            $notificationId
        );

        $notification->delete();
    }

    /**
     * Notify active tenant members who possess a specific permission.
     *
     * Every recipient gets an independent notification and therefore
     * an independent read state.
     */
    public function notifyByPermission(
        int $tenantId,
        string $permissionSlug,
        array $payload,
        string $eventKey,
        ?int $excludeUserId = null
    ): int {
        $recipients = DB::table('tenant_users as memberships')
            ->join(
                'role_permissions',
                'role_permissions.role_id',
                '=',
                'memberships.role_id'
            )
            ->join(
                'permissions',
                'permissions.id',
                '=',
                'role_permissions.permission_id'
            )
            ->where('memberships.tenant_id', $tenantId)
            ->where('memberships.status', 'active')
            ->where('permissions.slug', $permissionSlug)
            ->when(
                $excludeUserId !== null,
                fn ($query) => $query->where(
                    'memberships.user_id',
                    '!=',
                    $excludeUserId
                )
            )
            ->distinct()
            ->pluck('memberships.user_id');

        if ($recipients->isEmpty()) {
            return 0;
        }

        $now = now();
        $inserted = 0;

        foreach ($recipients as $recipientId) {
            $inserted += DB::table('notifications')->insertOrIgnore([
                'id' => (string) Str::uuid(),
                'tenant_id' => $tenantId,
                'user_id' => $recipientId,
                'type' => $payload['type'],
                'event_key' => $eventKey,
                'title' => $payload['title'],
                'message' => $payload['message'] ?? null,
                'data' => isset($payload['data'])
                    ? json_encode($payload['data'], JSON_THROW_ON_ERROR)
                    : null,
                'read_at' => null,
                'expires_at' => $payload['expires_at'] ?? null,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        return $inserted;
    }

    /**
     * Attempt to create notifications without interrupting the
     * business operation that triggered them.
     */
    public function notifyByPermissionSafely(
        int $tenantId,
        string $permissionSlug,
        array $payload,
        string $eventKey,
        ?int $excludeUserId = null
    ): void {
        try {
            $this->notifyByPermission(
                $tenantId,
                $permissionSlug,
                $payload,
                $eventKey,
                $excludeUserId
            );
        } catch (\Throwable $exception) {
            report($exception);
        }
    }

    private function findForUser(
        int $tenantId,
        int $userId,
        string $notificationId
    ): Notification {
        return Notification::query()
            ->where('tenant_id', $tenantId)
            ->where('user_id', $userId)
            ->findOrFail($notificationId);
    }
}
