<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Models\User;
use App\Services\RoomBlockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RoomBlockController extends Controller
{
    /**
     * Create a temporary room block.
     */
    public function store(
        Request $request,
        RoomBlockService $service
    ): JsonResponse {
        $data = $request->validate([
            'room_id' => [
                'required',
                'integer',
                'min:1',
            ],
            'start_at' => [
                'required',
                'date_format:Y-m-d H:i',
            ],
            'end_at' => [
                'required',
                'date_format:Y-m-d H:i',
                'after:start_at',
            ],
            'type' => [
                'required',
                'string',
                'in:maintenance,repair,cleaning,other',
            ],
            'reason' => [
                'nullable',
                'string',
                'max:255',
            ],
        ]);

        $actor = $request->user();

        if (! $actor instanceof User) {
            abort(401);
        }

        $result = $service->create(
            $this->membership($request),
            $actor,
            $data
        );

        return response()->json([
            'message' => 'Blocco della sala creato correttamente.',
            'room_block' => $result,
        ], 201);
    }

    /**
     * Update an existing room block.
     */
    public function update(
        Request $request,
        RoomBlockService $service,
        int $roomBlock
    ): JsonResponse {
        $data = $request->validate([
            'start_at' => [
                'required',
                'date_format:Y-m-d H:i',
            ],
            'end_at' => [
                'required',
                'date_format:Y-m-d H:i',
                'after:start_at',
            ],
            'type' => [
                'required',
                'string',
                'in:maintenance,repair,cleaning,other',
            ],
            'reason' => [
                'nullable',
                'string',
                'max:255',
            ],
        ]);

        $result = $service->update(
            $this->membership($request),
            $roomBlock,
            $data
        );

        return response()->json([
            'message' => 'Blocco della sala aggiornato correttamente.',
            'room_block' => $result,
        ]);
    }

    /**
     * Cancel a room block without deleting its history.
     */
    public function destroy(
        Request $request,
        RoomBlockService $service,
        int $roomBlock
    ): JsonResponse {
        $result = $service->cancel(
            $this->membership($request),
            $roomBlock
        );

        return response()->json([
            'message' => 'Blocco della sala annullato correttamente.',
            'room_block' => $result,
        ]);
    }

    /**
     * Resolve the active tenant membership.
     */
    private function membership(Request $request): TenantUser
    {
        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        if (! $membership instanceof TenantUser) {
            abort(
                500,
                'Il contesto dello studio non è stato inizializzato.'
            );
        }

        return $membership;
    }
}
