<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Models\User;
use App\Services\DentistAvailabilityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DentistAvailabilityController extends Controller
{
    /**
     * Create a professional availability slot.
     */
    public function store(
        Request $request,
        DentistAvailabilityService $service
    ): JsonResponse {
        $data = $request->validate([
            'dentist_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
            ],
            'day_of_week' => [
                'required',
                'integer',
                'between:0,6',
            ],
            'start_time' => [
                'required',
                'date_format:H:i',
            ],
            'end_time' => [
                'required',
                'date_format:H:i',
            ],
            'effective_from' => [
                'nullable',
                'date_format:Y-m-d',
            ],
            'effective_until' => [
                'nullable',
                'date_format:Y-m-d',
            ],
        ]);

        $result = $service->createAvailability(
            $this->membership($request),
            $data
        );

        return response()->json([
            'message' => 'Disponibilità creata correttamente.',
            'availability' => $result,
        ], 201);
    }

    /**
     * Update a professional availability slot.
     */
    public function update(
        Request $request,
        DentistAvailabilityService $service,
        int $availability
    ): JsonResponse {
        $data = $request->validate([
            'day_of_week' => [
                'required',
                'integer',
                'between:0,6',
            ],
            'start_time' => [
                'required',
                'date_format:H:i',
            ],
            'end_time' => [
                'required',
                'date_format:H:i',
            ],
            'effective_from' => [
                'nullable',
                'date_format:Y-m-d',
            ],
            'effective_until' => [
                'nullable',
                'date_format:Y-m-d',
            ],
        ]);

        $result = $service->updateAvailability(
            $this->membership($request),
            $availability,
            $data
        );

        return response()->json([
            'message' => 'Disponibilità aggiornata correttamente.',
            'availability' => $result,
        ]);
    }

    /**
     * Deactivate a professional availability slot.
     */
    public function destroy(
        Request $request,
        DentistAvailabilityService $service,
        int $availability
    ): JsonResponse {
        $result = $service->deactivateAvailability(
            $this->membership($request),
            $availability
        );

        return response()->json([
            'message' => 'Disponibilità disattivata correttamente.',
            'availability' => $result,
        ]);
    }

    /**
     * Submit a time-off request.
     */
    public function requestTimeOff(
        Request $request,
        DentistAvailabilityService $service
    ): JsonResponse {
        $data = $request->validate([
            'dentist_id' => [
                'sometimes',
                'nullable',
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
                'in:vacation,sick_leave,personal,training,other',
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

        $result = $service->requestTimeOff(
            $this->membership($request),
            $actor,
            $data
        );

        return response()->json([
            'message' => 'Richiesta di assenza inviata e in attesa di approvazione.',
            'time_off' => $result,
        ], 201);
    }

    /**
     * Approve or reject a pending time-off request.
     */
    public function reviewTimeOff(
        Request $request,
        DentistAvailabilityService $service,
        int $timeOff
    ): JsonResponse {
        $data = $request->validate([
            'decision' => [
                'required',
                'string',
                'in:approved,rejected',
            ],
        ]);

        $result = $service->reviewTimeOff(
            $this->membership($request),
            $timeOff,
            $data['decision']
        );

        return response()->json([
            'message' => $data['decision'] === 'approved'
                ? 'Richiesta di assenza approvata.'
                : 'Richiesta di assenza rifiutata.',
            'time_off' => $result,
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