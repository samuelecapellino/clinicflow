<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\EquipmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class EquipmentController extends Controller
{
    /**
     * Retrieve equipment directory.
     */
    public function index(
        Request $request,
        EquipmentService $equipmentService
    ): JsonResponse {
        $membership = $this->activeMembership($request);

        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => [
                'nullable',
                Rule::in([
                    'all',
                    'operational',
                    'maintenance',
                    'out_of_service',
                    'retired',
                ]),
            ],
            'category' => ['nullable', 'string', 'max:100'],
            'room_id' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        return response()->json(
            $equipmentService->index(
                $membership->tenant_id,
                $filters
            )
        );
    }

    /**
     * Retrieve one equipment record.
     */
    public function show(
        Request $request,
        int $equipment,
        EquipmentService $equipmentService
    ): JsonResponse {
        $membership = $this->activeMembership($request);

        return response()->json([
            'equipment' => $equipmentService->show(
                $membership->tenant_id,
                $equipment
            ),
        ]);
    }

    /**
     * Register new equipment.
     */
    public function store(
        Request $request,
        EquipmentService $equipmentService
    ): JsonResponse {
        $membership = $this->activeMembership($request);

        $data = $request->validate([
            'code' => [
                'required',
                'string',
                'max:80',
                Rule::unique('equipments', 'code')
                    ->where('tenant_id', $membership->tenant_id),
            ],
            'name' => ['required', 'string', 'max:180'],
            'category' => ['required', 'string', 'max:100'],

            'room_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
                Rule::exists('rooms', 'id')
                    ->where('tenant_id', $membership->tenant_id),
            ],

            'brand' => ['sometimes', 'nullable', 'string', 'max:120'],
            'model' => ['sometimes', 'nullable', 'string', 'max:120'],
            'serial_number' => ['sometimes', 'nullable', 'string', 'max:120'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'purchase_date' => ['sometimes', 'nullable', 'date'],
            'warranty_until' => ['sometimes', 'nullable', 'date'],
        ]);

        $equipment = $equipmentService->store(
            $membership->tenant_id,
            $data
        );

        return response()->json([
            'message' => 'Attrezzatura registrata correttamente.',
            'equipment' => $equipment,
        ], 201);
    }

    /**
     * Update equipment information.
     */
    public function update(
        Request $request,
        int $equipment,
        EquipmentService $equipmentService
    ): JsonResponse {
        $membership = $this->activeMembership($request);

        $data = $request->validate([
            'code' => [
                'required',
                'string',
                'max:80',
                Rule::unique('equipments', 'code')
                    ->where('tenant_id', $membership->tenant_id)
                    ->ignore($equipment),
            ],
            'name' => ['required', 'string', 'max:180'],
            'category' => ['required', 'string', 'max:100'],

            'room_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
                Rule::exists('rooms', 'id')
                    ->where('tenant_id', $membership->tenant_id),
            ],

            'brand' => ['sometimes', 'nullable', 'string', 'max:120'],
            'model' => ['sometimes', 'nullable', 'string', 'max:120'],
            'serial_number' => ['sometimes', 'nullable', 'string', 'max:120'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'purchase_date' => ['sometimes', 'nullable', 'date'],
            'warranty_until' => ['sometimes', 'nullable', 'date'],
        ]);

        $updatedEquipment = $equipmentService->update(
            $membership->tenant_id,
            $equipment,
            $data
        );

        return response()->json([
            'message' => 'Attrezzatura aggiornata correttamente.',
            'equipment' => $updatedEquipment,
        ]);
    }

    /**
     * Update equipment operational status.
     */
    public function updateStatus(
        Request $request,
        int $equipment,
        EquipmentService $equipmentService
    ): JsonResponse {
        $membership = $this->activeMembership($request);

        $data = $request->validate([
            'status' => [
                'required',
                Rule::in([
                    'operational',
                    'out_of_service',
                    'retired',
                ]),
            ],
        ]);

        $updatedEquipment = $equipmentService->updateStatus(
            $membership->tenant_id,
            $equipment,
            $data['status']
        );

        return response()->json([
            'message' => 'Stato dell’attrezzatura aggiornato correttamente.',
            'equipment' => $updatedEquipment,
        ]);
    }

    /**
     * Retrieve the active tenant membership.
     */
    private function activeMembership(
        Request $request
    ): TenantUser {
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