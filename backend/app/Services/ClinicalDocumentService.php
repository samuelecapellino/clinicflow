<?php

namespace App\Services;

use App\Models\ClinicalDocument;
use App\Models\ClinicalRecord;
use App\Models\Patient;
use App\Models\TenantUser;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class ClinicalDocumentService
{
    private const ALLOWED_EXTENSIONS = [
        'pdf',
        'jpg',
        'jpeg',
        'png',
        'webp',
    ];

    public function paginate(
        Patient $patient,
        int $perPage
    ): LengthAwarePaginator {
        return ClinicalDocument::query()
            ->where('tenant_id', $patient->tenant_id)
            ->where('patient_id', $patient->id)
            ->with('uploader:id,name')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->through(
                fn (ClinicalDocument $document): array =>
                    $this->present($document)
            );
    }

    /**
     * Store the uploaded file and its metadata.
     *
     * Files are written to a private tenant/patient directory.
     * If the database transaction fails, the stored file is removed.
     */
    public function upload(
        Patient $patient,
        User $user,
        array $data,
        UploadedFile $file
    ): ClinicalDocument {
        $extension = strtolower(
            (string) $file->guessExtension()
        );

        if (! in_array($extension, self::ALLOWED_EXTENSIONS, true)) {
            throw ValidationException::withMessages([
                'file' => [
                    'Il formato effettivo del file non è supportato.',
                ],
            ]);
        }

        $clinicalRecordId = $data['clinical_record_id'] ?? null;

        if ($clinicalRecordId !== null) {
            $recordExists = ClinicalRecord::query()
                ->where('tenant_id', $patient->tenant_id)
                ->where('patient_id', $patient->id)
                ->whereKey($clinicalRecordId)
                ->exists();

            if (! $recordExists) {
                throw ValidationException::withMessages([
                    'clinical_record_id' => [
                        'La registrazione clinica indicata non appartiene a questo paziente.',
                    ],
                ]);
            }
        }

        $directory = sprintf(
            'tenants/%d/patients/%d/clinical-documents',
            $patient->tenant_id,
            $patient->id
        );

        $storedName = Str::uuid()->toString()
            . '.'
            . $extension;

        $path = null;

        try {
            $path = Storage::disk('private')->putFileAs(
                $directory,
                $file,
                $storedName
            );

            if (! is_string($path) || $path === '') {
                throw new RuntimeException(
                    'Impossibile salvare il documento clinico.'
                );
            }

            return DB::transaction(function () use (
                $patient,
                $user,
                $data,
                $file,
                $path
            ): ClinicalDocument {
                return ClinicalDocument::create([
                    'tenant_id' => $patient->tenant_id,
                    'patient_id' => $patient->id,
                    'clinical_record_id' => $data['clinical_record_id'] ?? null,
                    'document_type' => $data['document_type'],
                    'original_name' => $this->safeOriginalName($file),
                    'stored_name' => basename($path),
                    'disk' => 'private',
                    'file_path' => $path,
                    'mime_type' => $file->getMimeType()
                        ?: 'application/octet-stream',
                    'file_size' => $file->getSize(),
                    'description' => $data['description'] ?? null,
                    'uploaded_by' => $user->id,
                ])->load('uploader:id,name');
            });
        } catch (Throwable $exception) {
            if ($path !== null) {
                Storage::disk('private')->delete($path);
            }

            throw $exception;
        }
    }

    /**
     * Resolve a document within the authorized patient and tenant.
     */
    public function find(
        Patient $patient,
        int $documentId
    ): ClinicalDocument {
        return ClinicalDocument::query()
            ->where('tenant_id', $patient->tenant_id)
            ->where('patient_id', $patient->id)
            ->with('uploader:id,name')
            ->findOrFail($documentId);
    }

    /**
     * Verify the stored file exists before returning it for download.
     */
    public function assertFileExists(
        ClinicalDocument $document
    ): void {
        if (! Storage::disk($document->disk)->exists($document->file_path)) {
            abort(404, 'Il file clinico richiesto non è disponibile.');
        }
    }

    private function safeOriginalName(UploadedFile $file): string
    {
        $name = str_replace(
            '\\',
            '/',
            $file->getClientOriginalName()
        );

        $name = basename($name);

        $name = preg_replace(
            '/[^\pL\pN._ -]/u',
            '_',
            $name
        ) ?: 'documento';

        $name = trim($name, " .\t\n\r\0\x0B");

        if ($name === '') {
            $name = 'documento';
        }

        return mb_substr($name, 0, 255);
    }

    /**
     * Never expose the private storage path or stored filename.
     */
    private function present(ClinicalDocument $document): array
    {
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
}