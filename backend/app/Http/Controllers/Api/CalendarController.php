<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Patient;
use App\Models\TenantUser;
use App\Services\CalendarService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Illuminate\Validation\Rule;

class CalendarController extends Controller
{
    /**
     * Return calendar events and supporting data for the active tenant.
     */
    public function __invoke(
        Request $request,
        CalendarService $calendarService
    ): JsonResponse {
        $filters = $request->validate([
            'from' => [
                'required',
                'date_format:Y-m-d',
            ],

            'to' => [
                'required',
                'date_format:Y-m-d',
                'after_or_equal:from',
            ],

            'dentist_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
            ],

            'room_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
            ],

            'treatment_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
            ],

            'status' => [
                'sometimes',
                'nullable',
                'string',
                Rule::in([
                    'scheduled',
                    'confirmed',
                    'checked_in',
                    'in_progress',
                    'completed',
                    'cancelled',
                    'no_show',
                ]),
            ],
        ]);

        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        if (! $membership instanceof TenantUser) {
            abort(
                500,
                'Il contesto dello studio non è stato inizializzato.'
            );
        }

        return response()->json(
            $calendarService->getCalendar(
                $membership,
                $filters
            )
        );
    }

    /**
     * Search active patients belonging to the authenticated tenant.
     *
     * Only the minimum information required to create an appointment
     * is returned.
     */
    public function searchPatients(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => [
                'required',
                'string',
                'min:2',
                'max:100',
            ],
        ]);

        $search = trim($filters['search']);

        if (mb_strlen($search) < 2) {
            throw ValidationException::withMessages([
                'search' => [
                    'Inserisci almeno due caratteri per cercare un paziente.',
                ],
            ]);
        }

        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        if (! $membership instanceof TenantUser) {
            abort(
                500,
                'Il contesto dello studio non è stato inizializzato.'
            );
        }

        $patients = Patient::query()
            ->where('tenant_id', $membership->tenant_id)
            ->where('is_active', true)
            ->where(function (Builder $query) use ($search) {
                $query
                    ->where('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('patient_number', 'like', "%{$search}%");
            })
            ->orderBy('last_name')
            ->orderBy('first_name')
            ->limit(20)
            ->get([
                'id',
                'patient_number',
                'first_name',
                'last_name',
            ]);

        return response()->json([
            'patients' => $patients,
        ]);
    }
}
