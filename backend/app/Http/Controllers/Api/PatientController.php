<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\PatientService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PatientController extends Controller
{
    /**
     * Return the patient directory.
     */
    public function index(
        Request $request,
        PatientService $service
    ): JsonResponse {
        $filters = $request->validate([
            'search' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],

            'status' => [
                'sometimes',
                'string',
                Rule::in(['active', 'archived', 'all']),
            ],

            'dentist_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
            ],

            'sort_by' => [
                'sometimes',
                'string',
                Rule::in([
                    'patient_number',
                    'first_name',
                    'last_name',
                    'date_of_birth',
                    'created_at',
                ]),
            ],

            'sort_direction' => [
                'sometimes',
                'string',
                Rule::in(['asc', 'desc']),
            ],

            'per_page' => [
                'sometimes',
                'integer',
                'between:5,100',
            ],

            'page' => [
                'sometimes',
                'integer',
                'min:1',
            ],
        ]);

        return response()->json(
            $service->index(
                $this->activeMembership($request),
                $filters
            )
        );
    }

    /**
     * Display an individual patient profile.
     */
    public function show(
        Request $request,
        int $patient,
        PatientService $service
    ): JsonResponse {
        return response()->json(
            $service->show(
                $this->activeMembership($request),
                $patient
            )
        );
    }

    /**
     * Create a patient.
     */
    public function store(
        Request $request,
        PatientService $service
    ): JsonResponse {
        $membership = $this->activeMembership($request);
        $data = $this->validatedPatientData(
            $request,
            (int) $membership->tenant_id
        );

        $patient = $service->create($membership, $data);

        return response()->json([
            'message' => 'Paziente registrato correttamente.',
            'patient' => $patient,
        ], 201);
    }

    /**
     * Update a patient.
     */
    public function update(
        Request $request,
        int $patient,
        PatientService $service
    ): JsonResponse {
        $membership = $this->activeMembership($request);
        $data = $this->validatedPatientData(
            $request,
            (int) $membership->tenant_id
        );

        $updatedPatient = $service->update(
            $membership,
            $patient,
            $data
        );

        return response()->json([
            'message' => 'Anagrafica aggiornata correttamente.',
            'patient' => $updatedPatient,
        ]);
    }

    /**
     * Archive a patient.
     */
    public function destroy(
        Request $request,
        int $patient,
        PatientService $service
    ): JsonResponse {
        $service->archive(
            $this->activeMembership($request),
            $patient
        );

        return response()->json([
            'message' => 'Paziente archiviato correttamente.',
        ]);
    }

    /**
     * Restore an archived patient.
     */
    public function restore(
        Request $request,
        int $patient,
        PatientService $service
    ): JsonResponse {
        $restoredPatient = $service->restore(
            $this->activeMembership($request),
            $patient
        );

        return response()->json([
            'message' => 'Paziente ripristinato correttamente.',
            'patient' => $restoredPatient,
        ]);
    }

    /**
     * Validate the administrative patient fields.
     */
    private function validatedPatientData(
        Request $request,
        int $tenantId
    ): array {
        return $request->validate([
            'first_name' => [
                'required',
                'string',
                'max:100',
            ],

            'last_name' => [
                'required',
                'string',
                'max:100',
            ],

            'email' => [
                'sometimes',
                'nullable',
                'email',
                'max:255',
            ],

            'phone' => [
                'sometimes',
                'nullable',
                'string',
                'max:30',
            ],

            'date_of_birth' => [
                'sometimes',
                'nullable',
                'date_format:Y-m-d',
                'before_or_equal:today',
            ],

            'gender' => [
                'sometimes',
                'nullable',
                'string',
                'max:30',
            ],

            'address' => [
                'sometimes',
                'nullable',
                'string',
                'max:255',
            ],

            'city' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],

            'postal_code' => [
                'sometimes',
                'nullable',
                'string',
                'max:20',
            ],

            'emergency_contact_name' => [
                'sometimes',
                'nullable',
                'string',
                'max:200',
            ],

            'emergency_contact_phone' => [
                'sometimes',
                'nullable',
                'string',
                'max:30',
            ],

            'administrative_notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:10000',
            ],

            'reference_dentist_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
                Rule::exists('dentists', 'id')
                    ->where('tenant_id', $tenantId)
                    ->where('is_active', true),
            ],
        ]);
    }

    /**
     * Retrieve the active tenant membership.
     */
    private function activeMembership(Request $request): TenantUser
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

        $membership->loadMissing('role');

        return $membership;
    }
}