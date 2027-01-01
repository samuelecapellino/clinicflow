<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Models\User;
use App\Services\ClinicalAccessService;
use App\Services\ClinicalAuditService;
use App\Services\PatientTreatmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PatientTreatmentController extends Controller
{
    private const STATUSES = [
        'planned',
        'approved',
        'in_progress',
        'completed',
        'cancelled',
        'on_hold',
    ];

    public function __construct(
        private readonly ClinicalAccessService $access,
        private readonly PatientTreatmentService $treatments,
        private readonly ClinicalAuditService $audit
    ) {
    }

    public function index(
        Request $request,
        int $patient
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.treatments.view'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $filters = $request->validate([
            'per_page' => [
                'sometimes',
                'integer',
                'min:1',
                'max:50',
            ],
        ]);

        $items = $this->treatments->paginate(
            $patientModel,
            (int) ($filters['per_page'] ?? 15)
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.treatments.listed',
            $patientModel,
            [
                'patient_id' => $patientModel->id,
                'result_count' => $items->total(),
            ]
        );

        return response()->json([
            'treatments' => $items,
        ]);
    }

    public function store(
        Request $request,
        int $patient
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.treatments.create'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $data = $request->validate([
            'treatment_id' => [
                'required',
                'integer',
                Rule::exists('treatments', 'id')
                    ->where('tenant_id', $membership->tenant_id)
                    ->where('is_active', true),
            ],
            'dentist_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('dentists', 'id')
                    ->where('tenant_id', $membership->tenant_id)
                    ->where('is_active', true),
            ],
            'quantity' => [
                'required',
                'integer',
                'min:1',
                'max:50',
            ],
            'planned_date' => [
                'sometimes',
                'nullable',
                'date',
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
                'max:5000',
            ],
            'clinical_notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
        ]);

        $item = $this->treatments->create(
            $patientModel,
            $membership,
            $user,
            $data
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.treatments.created',
            $item,
            [
                'patient_id' => $patientModel->id,
            ]
        );

        return response()->json([
            'treatment' => $item,
        ], 201);
    }

    public function show(
        Request $request,
        int $patient,
        int $patientTreatment
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.treatments.view'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $item = $this->treatments->find(
            $patientModel,
            $patientTreatment
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.treatments.viewed',
            $item,
            [
                'patient_id' => $patientModel->id,
            ]
        );

        return response()->json([
            'treatment' => $item,
        ]);
    }

    public function update(
        Request $request,
        int $patient,
        int $patientTreatment
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.treatments.update'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $data = $request->validate([
            'status' => [
                'sometimes',
                'required',
                'string',
                Rule::in(self::STATUSES),
            ],
            'planned_date' => [
                'sometimes',
                'nullable',
                'date',
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
                'max:5000',
            ],
            'clinical_notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
        ]);

        if ($data === []) {
            throw ValidationException::withMessages([
                'treatment' => [
                    'Indica almeno un campo da aggiornare.',
                ],
            ]);
        }

        $item = $this->treatments->update(
            $patientModel,
            $patientTreatment,
            $data
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.treatments.updated',
            $item,
            [
                'patient_id' => $patientModel->id,
                'changed_fields' => array_keys($data),
            ]
        );

        return response()->json([
            'treatment' => $item,
        ]);
    }

    /**
     * @return array{0: User, 1: TenantUser}
     */
    private function context(Request $request): array
    {
        $user = $request->user();

        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        abort_unless(
            $user instanceof User,
            401,
            'Autenticazione richiesta.'
        );

        abort_unless(
            $membership instanceof TenantUser,
            403,
            'Contesto dello studio non disponibile.'
        );

        return [$user, $membership];
    }
}