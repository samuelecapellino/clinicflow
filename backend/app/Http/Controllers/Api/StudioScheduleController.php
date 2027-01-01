<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Models\User;
use App\Services\StudioScheduleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StudioScheduleController extends Controller
{
    /**
     * Create a weekly studio opening-hours slot.
     */
    public function storeBusinessHour(
        Request $request,
        StudioScheduleService $service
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

        $result = $service->createBusinessHour(
            $this->membership($request),
            $data
        );

        return response()->json([
            'message' => 'Orario di apertura creato correttamente.',
            'business_hour' => $result,
        ], 201);
    }

    /**
     * Update a weekly studio opening-hours slot.
     */
    public function updateBusinessHour(
        Request $request,
        StudioScheduleService $service,
        int $businessHour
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

        $result = $service->updateBusinessHour(
            $this->membership($request),
            $businessHour,
            $data
        );

        return response()->json([
            'message' => 'Orario di apertura aggiornato correttamente.',
            'business_hour' => $result,
        ]);
    }

    /**
     * Deactivate a weekly studio opening-hours slot.
     */
    public function destroyBusinessHour(
        Request $request,
        StudioScheduleService $service,
        int $businessHour
    ): JsonResponse {
        $result = $service->deactivateBusinessHour(
            $this->membership($request),
            $businessHour
        );

        return response()->json([
            'message' => 'Orario di apertura disattivato correttamente.',
            'business_hour' => $result,
        ]);
    }

    /**
     * Create a studio closure or holiday.
     */
    public function storeClosure(
        Request $request,
        StudioScheduleService $service
    ): JsonResponse {
        $data = $request->validate([
            'title' => [
                'required',
                'string',
                'max:150',
            ],
            'type' => [
                'required',
                'string',
                'in:public_holiday,holiday,special_closure,other',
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

        $result = $service->createClosure(
            $this->membership($request),
            $actor,
            $data
        );

        return response()->json([
            'message' => 'Chiusura dello studio creata correttamente.',
            'closure' => $result,
        ], 201);
    }

    /**
     * Update a studio closure.
     */
    public function updateClosure(
        Request $request,
        StudioScheduleService $service,
        int $closure
    ): JsonResponse {
        $data = $request->validate([
            'title' => [
                'required',
                'string',
                'max:150',
            ],
            'type' => [
                'required',
                'string',
                'in:public_holiday,holiday,special_closure,other',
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
            'reason' => [
                'nullable',
                'string',
                'max:255',
            ],
        ]);

        $result = $service->updateClosure(
            $this->membership($request),
            $closure,
            $data
        );

        return response()->json([
            'message' => 'Chiusura dello studio aggiornata correttamente.',
            'closure' => $result,
        ]);
    }

    /**
     * Deactivate a closure without deleting its history.
     */
    public function destroyClosure(
        Request $request,
        StudioScheduleService $service,
        int $closure
    ): JsonResponse {
        $result = $service->deactivateClosure(
            $this->membership($request),
            $closure
        );

        return response()->json([
            'message' => 'Chiusura dello studio disattivata correttamente.',
            'closure' => $result,
        ]);
    }

    /**
     * Resolve the active tenant membership from the middleware.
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
