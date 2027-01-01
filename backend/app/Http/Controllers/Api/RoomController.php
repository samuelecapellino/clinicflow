<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Room;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class RoomController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['all', 'active', 'inactive'])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = Room::query()
            ->where('tenant_id', $membership->tenant_id)
            ->withCount('appointments')
            ->withCount([
                'appointments as active_appointments_count' => fn ($query) =>
                    $query->whereIn('status', [
                        'scheduled',
                        'confirmed',
                        'checked_in',
                        'in_progress',
                    ]),
            ]);

        if (! empty($filters['search'])) {
            $search = trim($filters['search']);

            $query->where(function ($builder) use ($search) {
                $builder
                    ->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('type', 'like', "%{$search}%");
            });
        }

        if (($filters['status'] ?? 'all') !== 'all') {
            $query->where(
                'is_active',
                $filters['status'] === 'active'
            );
        }

        return response()->json(
            $query
                ->orderBy('name')
                ->paginate($filters['per_page'] ?? 20)
        );
    }

    public function show(Request $request, int $room): JsonResponse
    {
        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        $room = Room::query()
            ->where('tenant_id', $membership->tenant_id)
            ->withCount('appointments')
            ->findOrFail($room);

        return response()->json([
            'room' => $room,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'code' => [
                'required',
                'string',
                'max:30',
                Rule::unique('rooms', 'code')
                    ->where('tenant_id', $membership->tenant_id),
            ],
            'type' => ['nullable', 'string', 'max:100'],
            'floor' => ['nullable', 'string', 'max:50'],
            'description' => ['nullable', 'string', 'max:5000'],
            'capacity' => ['required', 'integer', 'min:1', 'max:65535'],
        ]);

        $room = Room::create([
            ...$data,
            'tenant_id' => $membership->tenant_id,
            'is_active' => true,
        ]);

        return response()->json([
            'message' => 'Sala creata correttamente.',
            'room' => $room,
        ], 201);
    }

    public function update(
        Request $request,
        int $room
    ): JsonResponse {
        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        $room = Room::query()
            ->where('tenant_id', $membership->tenant_id)
            ->findOrFail($room);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'code' => [
                'required',
                'string',
                'max:30',
                Rule::unique('rooms', 'code')
                    ->where('tenant_id', $membership->tenant_id)
                    ->ignore($room->id),
            ],
            'type' => ['nullable', 'string', 'max:100'],
            'floor' => ['nullable', 'string', 'max:50'],
            'description' => ['nullable', 'string', 'max:5000'],
            'capacity' => ['required', 'integer', 'min:1', 'max:65535'],
        ]);

        $room->update($data);

        return response()->json([
            'message' => 'Sala aggiornata correttamente.',
            'room' => $room->fresh(),
        ]);
    }

    public function updateStatus(
        Request $request,
        int $room
    ): JsonResponse {
        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        $data = $request->validate([
            'is_active' => ['required', 'boolean'],
        ]);

        $updatedRoom = DB::transaction(function () use (
            $membership,
            $room,
            $data
        ) {
            $roomModel = Room::query()
                ->where('tenant_id', $membership->tenant_id)
                ->lockForUpdate()
                ->findOrFail($room);

            if (! $data['is_active'] && $roomModel->is_active) {
                $hasUpcomingAppointments = $roomModel->appointments()
                    ->whereIn('status', [
                        'scheduled',
                        'confirmed',
                        'checked_in',
                        'in_progress',
                    ])
                    ->where('end_at', '>', now())
                    ->exists();

                if ($hasUpcomingAppointments) {
                    throw ValidationException::withMessages([
                        'is_active' => [
                            'Non è possibile disattivare una sala con appuntamenti operativi futuri.',
                        ],
                    ]);
                }
            }

            $roomModel->update([
                'is_active' => $data['is_active'],
            ]);

            return $roomModel->fresh();
        });

        return response()->json([
            'message' => $updatedRoom->is_active
                ? 'Sala riattivata correttamente.'
                : 'Sala disattivata correttamente.',
            'room' => $updatedRoom,
        ]);
    }
}
