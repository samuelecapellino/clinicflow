<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\EquipmentMaintenanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class EquipmentMaintenanceController extends Controller
{
    /**
     * Retrieve maintenance history.
     */
    public function index(
        Request $request,
        EquipmentMaintenanceService $service
    ): JsonResponse {
        $membership = $this->activeMembership($request);

        $filters = $request->validate([
            'status' => [
                'nullable',
                Rule::in([
                    'all',
                    'reported',
                    'scheduled',
                    'in_progress',
                    'completed',
                    'cancelled',
                ]),
            ],
            'type' => [
                'nullable',
                Rule::in([
                    'all',
                    'preventive',
                    'breakdown',
                    'repair',
                    'inspection',
                ]),
            ],
            'equipment_id' => [
                'nullable',
                'integer',
                'min:1',
            ],
            'per_page' => [
                'nullable',
                'integer',
                'min:1',
                'max:100',
            ],
        ]);

        return response()->json(
            $service->index(
                $membership->tenant_id,
                $filters
            )
        );
    }

    /**
     * Retrieve maintenance details.
     */
    public function show(
        Request $request,
        int $maintenance,
        EquipmentMaintenanceService $service
    ): JsonResponse {
        $membership = $this->activeMembership($request);

        return response()->json([
            'maintenance' => $service->show(
                $membership->tenant_id,
                $maintenance
            ),
        ]);
    }

    /**
     * Register maintenance or report a breakdown.
     */
    public function store(
        Request $request,
        EquipmentMaintenanceService $service
    ): JsonResponse {
        $membership = $this->activeMembership($request);

        $data = $request->validate([
            'equipment_id' => [
                'required',
                'integer',
                'min:1',
                Rule::exists('equipments', 'id')
                    ->where('tenant_id', $membership->tenant_id),
            ],
            'type' => [
                'required',
                Rule::in([
                    'preventive',
                    'breakdown',
                    'repair',
                    'inspection',
                ]),
            ],
            'title' => [
                'required',
                'string',
                'max:180',
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
                'max:5000',
            ],
            'start_at' => [
                'required',
                'date_format:Y-m-d H:i:s',
            ],
            'end_at' => [
                'sometimes',
                'nullable',
                'date_format:Y-m-d H:i:s',
            ],
            'technician_name' => [
                'sometimes',
                'nullable',
                'string',
                'max:180',
            ],
            'vendor_name' => [
                'sometimes',
                'nullable',
                'string',
                'max:180',
            ],
            'cost' => [
                'sometimes',
                'nullable',
                'numeric',
                'min:0',
                'max:9999999999.99',
            ],
        ]);

        $maintenance = $service->store(
            $membership->tenant_id,
            $request->user()->id,
            $data
        );

        return response()->json([
            'message' => $maintenance->status === 'reported'
                ? 'Guasto segnalato correttamente. Attrezzatura resa indisponibile.'
                : 'Manutenzione programmata correttamente.',
            'maintenance' => $maintenance,
        ], 201);
    }

    /**
     * Update a reported or scheduled maintenance.
     */
    public function update(
        Request $request,
        int $maintenance,
        EquipmentMaintenanceService $service
    ): JsonResponse {
        $membership = $this->activeMembership($request);

        $data = $request->validate([
            'title' => [
                'required',
                'string',
                'max:180',
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
                'max:5000',
            ],
            'start_at' => [
                'required',
                'date_format:Y-m-d H:i:s',
            ],
            'end_at' => [
                'sometimes',
                'nullable',
                'date_format:Y-m-d H:i:s',
            ],
            'technician_name' => [
                'sometimes',
                'nullable',
                'string',
                'max:180',
            ],
            'vendor_name' => [
                'sometimes',
                'nullable',
                'string',
                'max:180',
            ],
            'cost' => [
                'sometimes',
                'nullable',
                'numeric',
                'min:0',
                'max:9999999999.99',
            ],
        ]);

        $updated = $service->update(
            $membership->tenant_id,
            $maintenance,
            $data
        );

        return response()->json([
            'message' => 'Intervento aggiornato correttamente.',
            'maintenance' => $updated,
        ]);
    }

    /**
     * Update the maintenance lifecycle status.
     */
    public function updateStatus(
        Request $request,
        int $maintenance,
        EquipmentMaintenanceService $service
    ): JsonResponse {
        $membership = $this->activeMembership($request);

        $data = $request->validate([
            'status' => [
                'required',
                Rule::in([
                    'scheduled',
                    'in_progress',
                    'completed',
                    'cancelled',
                ]),
            ],
        ]);

        $updated = $service->updateStatus(
            $membership->tenant_id,
            $maintenance,
            $data['status']
        );

        return response()->json([
            'message' => 'Stato dell’intervento aggiornato correttamente.',
            'maintenance' => $updated,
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