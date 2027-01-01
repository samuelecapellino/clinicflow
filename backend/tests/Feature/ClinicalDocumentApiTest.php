<?php

namespace Tests\Feature;

use App\Models\ClinicalDocument;
use App\Models\Patient;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ClinicalDocumentApiTest extends TestCase
{
    use RefreshDatabase;

    private function createContext(
        string $suffix,
        string $roleSlug = 'owner',
        array $permissions = [
            'clinical.documents.view',
            'clinical.documents.upload',
        ]
    ): array {
        $tenant = Tenant::create([
            'name' => 'Document Studio ' . $suffix,
            'slug' => 'document-studio-' . strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::firstOrCreate(
            ['slug' => $roleSlug],
        [
            'name' => ucfirst($roleSlug),
            'scope' => 'tenant',
            'description' => 'Clinical document test role.',
        ]);

        $user = User::create([
            'name' => ucfirst($roleSlug) . ' ' . $suffix,
            'email' => strtolower($suffix) . '@document-test.example',
            'password' => 'ClinicFlow-Test-2026!',
        ]);

        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();

        $membership = TenantUser::create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'role_id' => $role->id,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        foreach ($permissions as $slug) {
            $permission = Permission::firstOrCreate(
                ['slug' => $slug],
                [
                    'name' => $slug,
                    'scope' => 'tenant',
                    'description' => 'Clinical document test permission.',
                ]
            );

            DB::table('role_permissions')->insertOrIgnore([
                'role_id' => $role->id,
                'permission_id' => $permission->id,
                'created_at' => now(),
            ]);
        }

        return [
            'tenant' => $tenant,
            'role' => $role,
            'user' => $user,
            'membership' => $membership,
        ];
    }

    private function createPatient(
        array $context,
        string $suffix
    ): Patient {
        return Patient::create([
            'tenant_id' => $context['tenant']->id,
            'patient_number' => 'DOC-' . strtoupper($suffix),
            'first_name' => 'Patient',
            'last_name' => $suffix,
            'is_active' => true,
        ]);
    }

    public function test_owner_can_upload_list_and_download_a_private_clinical_document(): void
    {
        Storage::fake('private');

        $context = $this->createContext('Owner');
        $patient = $this->createPatient($context, 'OWNER');

        $uploadResponse = $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/clinical-documents",
                [
                    'document_type' => 'radiograph',
                    'description' => 'Radiografia dimostrativa.',
                    'file' => UploadedFile::fake()->create(
                        'radiografia.pdf',
                        100,
                        'application/pdf'
                    ),
                ]
            );

        $uploadResponse->assertCreated()
            ->assertJsonPath('document.patient_id', $patient->id)
            ->assertJsonPath('document.document_type', 'radiograph')
            ->assertJsonPath('document.original_name', 'radiografia.pdf');

        $documentId = (int) $uploadResponse->json('document.id');

        $document = ClinicalDocument::findOrFail($documentId);

        $this->assertSame('private', $document->disk);

        Storage::disk('private')->assertExists(
            $document->file_path
        );

        // The API must never reveal the private storage path.
        $this->assertArrayNotHasKey(
            'file_path',
            $uploadResponse->json('document')
        );

        $this->assertArrayNotHasKey(
            'stored_name',
            $uploadResponse->json('document')
        );

        // List.
        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/clinical-documents"
            )
            ->assertOk()
            ->assertJsonCount(1, 'documents.data');

        // Download.
        $this->actingAs($context['user'])
            ->get(
                "/api/patients/{$patient->id}/clinical-documents/{$documentId}/download"
            )
            ->assertDownload('radiografia.pdf');

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event' => 'clinical.documents.uploaded',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event' => 'clinical.documents.listed',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event' => 'clinical.documents.downloaded',
        ]);
    }

    public function test_document_cannot_be_attached_to_another_patients_clinical_record(): void
    {
        Storage::fake('private');

        $context = $this->createContext('RecordMismatch');

        $patient = $this->createPatient(
            $context,
            'DOCUMENTOWNER'
        );

        $otherPatient = $this->createPatient(
            $context,
            'DOCUMENTOTHER'
        );

        $record = \App\Models\ClinicalRecord::create([
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $otherPatient->id,
            'recorded_at' => now(),
            'record_type' => 'visit',
            'title' => 'Visita altro paziente',
            'created_by' => $context['user']->id,
        ]);

        $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/clinical-documents",
                [
                    'document_type' => 'report',
                    'clinical_record_id' => $record->id,
                    'file' => UploadedFile::fake()->create(
                        'referto.pdf',
                        100,
                        'application/pdf'
                    ),
                ]
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('clinical_record_id');

        $this->assertDatabaseCount('clinical_documents', 0);
    }

    public function test_admin_without_document_permissions_cannot_access_clinical_files(): void
    {
        Storage::fake('private');

        $context = $this->createContext(
            'Admin',
            'admin',
            ['patients.view']
        );

        $patient = $this->createPatient($context, 'ADMIN');

        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/clinical-documents"
            )
            ->assertForbidden();

        $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/clinical-documents",
                [
                    'document_type' => 'report',
                    'file' => UploadedFile::fake()->create(
                        'referto.pdf',
                        100,
                        'application/pdf'
                    ),
                ]
            )
            ->assertForbidden();

        $this->assertDatabaseCount('clinical_documents', 0);
    }

    public function test_user_cannot_download_a_document_from_another_tenant(): void
    {
        Storage::fake('private');

        $alpha = $this->createContext('TenantAlpha');
        $beta = $this->createContext('TenantBeta');

        $betaPatient = $this->createPatient(
            $beta,
            'BETAPATIENT'
        );

        $betaFile = UploadedFile::fake()->create(
            'riservato.pdf',
            100,
            'application/pdf'
        );

        $upload = $this->actingAs($beta['user'])
            ->postJson(
                "/api/patients/{$betaPatient->id}/clinical-documents",
                [
                    'document_type' => 'report',
                    'file' => $betaFile,
                ]
            );

        $upload->assertCreated();

        $documentId = (int) $upload->json('document.id');

        $this->actingAs($alpha['user'])
            ->get(
                "/api/patients/{$betaPatient->id}/clinical-documents/{$documentId}/download"
            )
            ->assertNotFound();

        $this->assertDatabaseHas('clinical_documents', [
            'id' => $documentId,
            'tenant_id' => $beta['tenant']->id,
        ]);
    }
}