<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ClinicalDocument;
use App\Models\TenantUser;
use App\Models\User;
use App\Services\ClinicalAccessService;
use App\Services\ClinicalAuditService;
use App\Services\ClinicalDocumentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ClinicalDocumentController extends Controller
{
    private const DOCUMENT_TYPES = [
        'radiograph',
        'photograph',
        'report',
        'consent',
        'prescription',
        'other',
    ];

    public function __construct(
        private readonly ClinicalAccessService $access,
        private readonly ClinicalDocumentService $documents,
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
            'clinical.documents.view'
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

        $documents = $this->documents->paginate(
            $patientModel,
            (int) ($filters['per_page'] ?? 15)
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.documents.listed',
            $patientModel,
            [
                'patient_id' => $patientModel->id,
                'result_count' => $documents->total(),
            ]
        );

        return response()->json([
            'documents' => $documents,
        ]);
    }

    public function store(
        Request $request,
        int $patient
    ): JsonResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.documents.upload'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $data = $request->validate([
            'document_type' => [
                'required',
                'string',
                Rule::in(self::DOCUMENT_TYPES),
            ],
            'clinical_record_id' => [
                'sometimes',
                'nullable',
                'integer',
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
                'max:500',
            ],
            'file' => [
                'required',
                'file',
                'mimes:pdf,jpg,jpeg,png,webp',
                'max:20480',
            ],
        ]);

        $file = $request->file('file');

        abort_unless(
            $file !== null,
            422,
            'Il file da caricare non è presente.'
        );

        $document = $this->documents->upload(
            $patientModel,
            $user,
            $data,
            $file
        );

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.documents.uploaded',
            $document,
            [
                'patient_id' => $patientModel->id,
                'document_id' => $document->id,
                'document_type' => $document->document_type,
                'file_size' => $document->file_size,
            ]
        );

        return response()->json([
            'document' => $this->presentDocument($document),
        ], 201);
    }

    public function download(
        Request $request,
        int $patient,
        int $clinicalDocument
    ): StreamedResponse {
        [$user, $membership] = $this->context($request);

        $this->access->assertPermission(
            $membership,
            'clinical.documents.view'
        );

        $patientModel = $this->access->resolvePatient(
            $membership,
            $patient
        );

        $document = $this->documents->find(
            $patientModel,
            $clinicalDocument
        );

        $this->documents->assertFileExists($document);

        $this->audit->log(
            $request,
            $membership,
            $user,
            'clinical.documents.downloaded',
            $document,
            [
                'patient_id' => $patientModel->id,
                'document_id' => $document->id,
                'document_type' => $document->document_type,
                'file_size' => $document->file_size,
            ]
        );

        return Storage::disk($document->disk)->download(
            $document->file_path,
            $document->original_name,
            [
                'Content-Type' => $document->mime_type,
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'private, no-store',
            ]
        );
    }

    private function presentDocument(
        ClinicalDocument $document
    ): array {
        return [
            'id' => $document->id,
            'patient_id' => $document->patient_id,
            'clinical_record_id' => $document->clinical_record_id,
            'document_type' => $document->document_type,
            'original_name' => $document->original_name,
            'mime_type' => $document->mime_type,
            'file_size' => $document->file_size,
            'description' => $document->description,
            'uploaded_by' => $document->uploaded_by,
            'uploader_name' => $document->uploader?->name,
            'created_at' => $document->created_at?->toIso8601String(),
        ];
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