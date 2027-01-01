<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Models\User;
use App\Services\ClinicalAccessService;
use App\Services\ClinicalAuditService;
use App\Services\OdontogramService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class OdontogramController extends Controller
{
    private const CONDITIONS = [
        'healthy',
        'caries',
        'filling',
        'crown',
        'implant',
        'missing',
        'root_canal',
        'fracture',
        'extraction_planned',
        'bridge',
        'sealant',
        'unerupted',
        'residual_root',
    ];

    private const SURFACES = [
        'mesial',
        'distal',
        'occlusal',
        'buccal',
        'lingual',
        'incisal',
        'cervical',
    ];

    public function __construct(
        private readonly ClinicalAccessService $access,
        private readonly OdontogramService $odontograms,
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
            'clinical.odontograms.view'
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
                'max:30',
            ],
        ]);

        $odontograms = $this->odontograms->paginate(
            $patientModel,
            (int) ($filters['per_page'] ?? 10)
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.odontograms.listed',
            $patientModel,
            [
                'patient_id' => $patientModel->id,
                'result_count' => $odontograms->total(),
            ]
        );

        return response()->json([
            'odontograms' => $odontograms,
        ]);
    }

    public function store(
        Request $request,
        int $patient
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.odontograms.manage'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $data = $request->validate([
            'chart_data' => [
                'required',
                'array',
                'min:1',
                'max:52',
            ],
            'chart_data.*' => [
                'required',
                'array:condition,surfaces,notes',
            ],
            'chart_data.*.condition' => [
                'required',
                'string',
                Rule::in(self::CONDITIONS),
            ],
            'chart_data.*.surfaces' => [
                'sometimes',
                'array',
                'max:7',
            ],
            'chart_data.*.surfaces.*' => [
                'string',
                'distinct',
                Rule::in(self::SURFACES),
            ],
            'chart_data.*.notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:500',
            ],
            'recorded_at' => [
                'sometimes',
                'required',
                'date',
            ],
            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:1000',
            ],
        ]);

        $invalidTeeth = array_diff(
            array_map(
                'strval',
                array_keys($data['chart_data'])
            ),
            array_map(
                'strval',
                OdontogramService::TOOTH_CODES
            )
        );

        if ($invalidTeeth !== []) {
            throw ValidationException::withMessages([
                'chart_data' => [
                    'L’odontogramma contiene numerazioni dentali non valide: '
                    . implode(', ', $invalidTeeth),
                ],
            ]);
        }

        $odontogram = $this->odontograms->create(
            $patientModel,
            $user,
            $data
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.odontograms.created',
            $odontogram,
            [
                'patient_id' => $patientModel->id,
            ]
        );

        return response()->json([
            'odontogram' => $this->odontograms->presentDetail(
                $odontogram
            ),
        ], 201);
    }

    public function show(
        Request $request,
        int $patient,
        int $odontogram
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.odontograms.view'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $odontogramModel = $this->odontograms->find(
            $patientModel,
            $odontogram
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.odontograms.viewed',
            $odontogramModel,
            [
                'patient_id' => $patientModel->id,
            ]
        );

        return response()->json([
            'odontogram' => $this->odontograms->presentDetail(
                $odontogramModel
            ),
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