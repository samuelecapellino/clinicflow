<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Patient;
use App\Models\TenantUser;
use App\Models\User;
use App\Services\ClinicalAccessService;
use App\Services\ClinicalAuditService;
use App\Services\TreatmentPlanService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TreatmentPlanController extends Controller
{
    private const STATUSES = [
        'draft',
        'proposed',
        'approved',
        'in_progress',
        'completed',
        'cancelled',
        'on_hold',
    ];

    public function __construct(
        private readonly ClinicalAccessService $access,
        private readonly TreatmentPlanService $plans,
        private readonly ClinicalAuditService $audit
    ) {
    }

    /**
     * List treatment plans belonging to a patient.
     */
    public function index(
        Request $request,
        int $patient
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'treatment-plans.view'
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

        $plans = $this->plans->paginate(
            $patientModel,
            (int) ($filters['per_page'] ?? 15)
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'treatment-plans.listed',
            $patientModel,
            [
                'patient_id' => $patientModel->id,
                'result_count' => $plans->total(),
            ]
        );

        return response()->json([
            'plans' => $plans,
        ]);
    }

    /**
     * Create a treatment plan with multiple treatment items.
     */
    public function store(
        Request $request,
        int $patient
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'treatment-plans.create'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $data = $request->validate([
            'title' => [
                'required',
                'string',
                'max:150',
            ],
            'dentist_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('dentists', 'id')
                    ->where('tenant_id', $membership->tenant_id)
                    ->where('is_active', true),
            ],
            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
            'items' => [
                'required',
                'array',
                'min:1',
                'max:30',
            ],
            'items.*' => [
                'required',
                'array',
            ],
            'items.*.treatment_id' => [
                'required',
                'integer',
                Rule::exists('treatments', 'id')
                    ->where('tenant_id', $membership->tenant_id)
                    ->where('is_active', true),
            ],
            'items.*.dentist_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('dentists', 'id')
                    ->where('tenant_id', $membership->tenant_id)
                    ->where('is_active', true),
            ],
            'items.*.quantity' => [
                'required',
                'integer',
                'min:1',
                'max:50',
            ],
            'items.*.planned_date' => [
                'sometimes',
                'nullable',
                'date',
            ],
            'items.*.description' => [
                'sometimes',
                'nullable',
                'string',
                'max:5000',
            ],
            'items.*.clinical_notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
        ]);

        $plan = $this->plans->create(
            $patientModel,
            $membership,
            $user,
            $data
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'treatment-plans.created',
            $plan,
            [
                'patient_id' => $patientModel->id,
                'treatment_plan_id' => $plan->id,
                'result_count' => $plan->items->count(),
            ]
        );

        return response()->json([
            'plan' => $this->plans->presentDetail($plan),
        ], 201);
    }

    /**
     * Show one treatment plan.
     */
    public function show(
        Request $request,
        int $patient,
        int $treatmentPlan
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'treatment-plans.view'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $plan = $this->plans->find(
            $patientModel,
            $treatmentPlan
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'treatment-plans.viewed',
            $plan,
            [
                'patient_id' => $patientModel->id,
                'treatment_plan_id' => $plan->id,
                'result_count' => $plan->items->count(),
            ]
        );

        return response()->json([
            'plan' => $this->plans->presentDetail($plan),
        ]);
    }

    /**
     * Update plan information or its status.
     */
    public function update(
        Request $request,
        int $patient,
        int $treatmentPlan
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'treatment-plans.update'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $data = $request->validate([
            'title' => [
                'sometimes',
                'required',
                'string',
                'max:150',
            ],
            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
            'status' => [
                'sometimes',
                'required',
                'string',
                Rule::in(self::STATUSES),
            ],
        ]);

        if ($data === []) {
            throw ValidationException::withMessages([
                'plan' => [
                    'Indica almeno un campo da aggiornare.',
                ],
            ]);
        }

        $plan = $this->plans->update(
            $patientModel,
            $treatmentPlan,
            $data
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'treatment-plans.updated',
            $plan,
            [
                'patient_id' => $patientModel->id,
                'treatment_plan_id' => $plan->id,
                'changed_fields' => array_keys($data),
            ]
        );

        return response()->json([
            'plan' => $this->plans->presentDetail($plan),
        ]);
    }

    /**
     * Resolve authenticated user and active tenant membership.
     *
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
