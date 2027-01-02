<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class NotificationController extends Controller
{
    public function index(
        Request $request,
        NotificationService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'type' => ['nullable', 'string', 'max:150'],
            'status' => [
                'nullable',
                Rule::in(['all', 'read', 'unread']),
            ],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        return response()->json(
            $service->index(
                (int) $membership->tenant_id,
                (int) $request->user()->id,
                $filters
            )
        );
    }

    public function unreadCount(
        Request $request,
        NotificationService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        return response()->json([
            'unread_count' => $service->unreadCount(
                (int) $membership->tenant_id,
                (int) $request->user()->id
            ),
        ]);
    }

    public function markAsRead(
        Request $request,
        string $notification,
        NotificationService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $updated = $service->markAsRead(
            (int) $membership->tenant_id,
            (int) $request->user()->id,
            $notification
        );

        return response()->json([
            'message' => 'Notifica segnata come letta.',
            'notification' => $updated,
        ]);
    }

    public function markAsUnread(
        Request $request,
        string $notification,
        NotificationService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $updated = $service->markAsUnread(
            (int) $membership->tenant_id,
            (int) $request->user()->id,
            $notification
        );

        return response()->json([
            'message' => 'Notifica segnata come non letta.',
            'notification' => $updated,
        ]);
    }

    public function markAllAsRead(
        Request $request,
        NotificationService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $count = $service->markAllAsRead(
            (int) $membership->tenant_id,
            (int) $request->user()->id
        );

        return response()->json([
            'message' => 'Notifiche aggiornate correttamente.',
            'updated_count' => $count,
        ]);
    }

    public function destroy(
        Request $request,
        string $notification,
        NotificationService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $service->delete(
            (int) $membership->tenant_id,
            (int) $request->user()->id,
            $notification
        );

        return response()->json([
            'message' => 'Notifica eliminata correttamente.',
        ]);
    }

    private function membership(Request $request): TenantUser
    {
        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        abort_unless(
            $membership instanceof TenantUser,
            403,
            'Contesto dello studio non disponibile.'
        );

        return $membership;
    }
}
