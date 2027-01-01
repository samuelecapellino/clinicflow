<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ClinicalRecord;
use App\Models\Patient;
use App\Models\TenantUser;
use App\Models\User;
use App\Services\ClinicalAccessService;
use App\Services\ClinicalAuditService;
use App\Services\ClinicalRecordService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use App\Models\Tenant;
class ClinicalRecordController extends Controller
{
    private const RECORD_TYPES = [
        'visit',
        'anamnesis',
        'follow_up',
        'emergency',
        'other',
    ];

    public function __construct(
        private readonly ClinicalAccessService $access,
        private readonly ClinicalRecordService $records,
        private readonly ClinicalAuditService $audit
    ) {
    }



    /**
     * Return the clinical directory for the active tenant.
     *
     * Only the minimum patient information required to identify
     * and open a clinical folder is exposed.
     */
    public function directory(Request $request): JsonResponse
    {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.records.view'
        );

        $filters = $request->validate([
            'search' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
            'per_page' => [
                'sometimes',
                'integer',
                'between:5,50',
            ],
            'page' => [
                'sometimes',
                'integer',
                'min:1',
            ],
        ]);

        $tenantId = (int) $membership->tenant_id;

        $query = $this->access
            ->accessiblePatientsQuery($membership)
            ->with([
                'referenceDentist.tenantUser.user:id,name',
            ])
            ->withCount([
                'clinicalRecords as clinical_records_count' =>
                    fn ($builder) => $builder->where(
                        'tenant_id',
                        $tenantId
                    ),

                'odontograms as odontograms_count' =>
                    fn ($builder) => $builder->where(
                        'tenant_id',
                        $tenantId
                    ),

                'clinicalDocuments as clinical_documents_count' =>
                    fn ($builder) => $builder->where(
                        'tenant_id',
                        $tenantId
                    ),

                'patientTreatments as patient_treatments_count' =>
                    fn ($builder) => $builder->where(
                        'tenant_id',
                        $tenantId
                    ),
            ]);

        $search = trim($filters['search'] ?? '');

        if ($search !== '') {
            $query->where(function ($builder) use ($search): void {
                $builder
                    ->where('patient_number', 'like', "%{$search}%")
                    ->orWhere('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%");
            });
        }

        $patients = $query
            ->orderBy('last_name')
            ->orderBy('first_name')
            ->orderBy('id')
            ->paginate((int) ($filters['per_page'] ?? 12))
            ->withQueryString()
            ->through(
                fn (Patient $patient): array => [
                    'id' => $patient->id,
                    'patient_number' => $patient->patient_number,
                    'first_name' => $patient->first_name,
                    'last_name' => $patient->last_name,

                    'reference_dentist' => $patient->referenceDentist
                        ? [
                            'id' => $patient->referenceDentist->id,
                            'name' => $patient->referenceDentist
                                ->tenantUser?->user?->name,
                        ]
                        : null,

                    'clinical_records_count' =>
                        $patient->clinical_records_count,

                    'odontograms_count' =>
                        $patient->odontograms_count,

                    'clinical_documents_count' =>
                        $patient->clinical_documents_count,

                    'patient_treatments_count' =>
                        $patient->patient_treatments_count,
                ]
            );

        $tenant = Tenant::query()->findOrFail($tenantId);

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.records.directory_listed',
            $tenant,
            [
                'result_count' => $patients->total(),
            ]
        );

        return response()->json([
            'patients' => $patients,
        ]);
    }

    /**
     * List the clinical records of one patient.
     */
    public function index(
        Request $request,
        int $patient
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.records.view'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $filters = $request->validate([
            'record_type' => [
                'sometimes',
                'string',
                Rule::in(self::RECORD_TYPES),
            ],
            'per_page' => [
                'sometimes',
                'integer',
                'min:1',
                'max:50',
            ],
        ]);

        $records = $this->records->paginate(
            $patientModel,
            $filters['record_type'] ?? null,
            (int) ($filters['per_page'] ?? 15)
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.records.listed',
            $patientModel,
            [
                'patient_id' => $patientModel->id,
                'result_count' => $records->total(),
            ]
        );

        return response()->json([
            'records' => $records,
        ]);
    }

    /**
     * Create a clinical record for one patient.
     */
    public function store(
        Request $request,
        int $patient
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.records.create'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $data = $request->validate([
            'record_type' => [
                'required',
                Rule::in(self::RECORD_TYPES),
            ],
            'recorded_at' => [
                'sometimes',
                'required',
                'date',
            ],
            'title' => [
                'nullable',
                'string',
                'max:150',
            ],
            'anamnesis' => [
                'nullable',
                'string',
                'max:20000',
            ],
            'diagnosis' => [
                'nullable',
                'string',
                'max:20000',
            ],
            'notes' => [
                'nullable',
                'string',
                'max:20000',
            ],
            'clinical_findings' => [
                'nullable',
                'string',
                'max:20000',
            ],
        ]);

        $record = $this->records->create(
            $patientModel,
            $user,
            $data
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.records.created',
            $record,
            [
                'patient_id' => $patientModel->id,
                'record_id' => $record->id,
                'record_type' => $record->record_type,
                'changed_fields' => array_keys($data),
            ]
        );

        return response()->json([
            'record' => $this->records->presentDetail($record),
        ], 201);
    }

    /**
     * Show one clinical record.
     */
    public function show(
        Request $request,
        int $patient,
        int $clinicalRecord
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.records.view'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $record = $this->records->find(
            $patientModel,
            $clinicalRecord
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.records.viewed',
            $record,
            [
                'patient_id' => $patientModel->id,
                'record_id' => $record->id,
                'record_type' => $record->record_type,
            ]
        );

        return response()->json([
            'record' => $this->records->presentDetail($record),
        ]);
    }

    /**
     * Update one clinical record.
     */
    public function update(
        Request $request,
        int $patient,
        int $clinicalRecord
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.records.update'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $data = $request->validate([
            'record_type' => [
                'sometimes',
                'required',
                Rule::in(self::RECORD_TYPES),
            ],
            'recorded_at' => [
                'sometimes',
                'required',
                'date',
            ],
            'title' => [
                'sometimes',
                'nullable',
                'string',
                'max:150',
            ],
            'anamnesis' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
            'diagnosis' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
            'clinical_findings' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
        ]);

        if ($data === []) {
            throw ValidationException::withMessages([
                'record' => [
                    'Indica almeno un campo da aggiornare.',
                ],
            ]);
        }

        $record = $this->records->update(
            $patientModel,
            $clinicalRecord,
            $data
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.records.updated',
            $record,
            [
                'patient_id' => $patientModel->id,
                'record_id' => $record->id,
                'record_type' => $record->record_type,
                'changed_fields' => array_keys($data),
            ]
        );

        return response()->json([
            'record' => $this->records->presentDetail($record),
        ]);
    }

    /**
     * Read the tenant membership and authenticated user set by middleware.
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