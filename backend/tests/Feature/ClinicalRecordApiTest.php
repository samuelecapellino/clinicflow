<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\ClinicalRecord;
use App\Models\Dentist;
use App\Models\Patient;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ClinicalRecordApiTest extends TestCase
{
    use RefreshDatabase;

    private function createContext(
        string $suffix,
        string $roleSlug = 'owner',
        array $permissions = [
            'clinical.records.view',
            'clinical.records.create',
            'clinical.records.update',
        ]
    ): array {
        $tenant = Tenant::create([
            'name' => 'Clinical Studio ' . $suffix,
            'slug' => 'clinical-studio-' . strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => ucfirst($roleSlug) . ' ' . $suffix,
            'slug' => $roleSlug,
            'scope' => 'tenant',
            'description' => 'Clinical API test role.',
        ]);

        $user = User::create([
            'name' => ucfirst($roleSlug) . ' ' . $suffix,
            'email' => strtolower($suffix) . '@clinical-test.example',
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
                    'description' => 'Clinical API test permission.',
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
        string $suffix,
        ?int $dentistId = null
    ): Patient {
        return Patient::create([
            'tenant_id' => $context['tenant']->id,
            'reference_dentist_id' => $dentistId,
            'patient_number' => 'CLIN-' . strtoupper($suffix),
            'first_name' => 'Patient',
            'last_name' => $suffix,
            'email' => strtolower($suffix) . '@patient-test.example',
            'is_active' => true,
        ]);
    }

    private function createRecord(
        Patient $patient,
        User $user
    ): ClinicalRecord {
        return ClinicalRecord::create([
            'tenant_id' => $patient->tenant_id,
            'patient_id' => $patient->id,
            'recorded_at' => now(),
            'record_type' => 'visit',
            'title' => 'Visita di controllo',
            'anamnesis' => 'Anamnesi dimostrativa.',
            'diagnosis' => 'Diagnosi dimostrativa.',
            'notes' => 'Nota clinica di test.',
            'clinical_findings' => 'Riscontro clinico dimostrativo.',
            'created_by' => $user->id,
        ]);
    }

    public function test_owner_can_create_list_show_and_update_clinical_records(): void
    {
        $context = $this->createContext('Owner');

        $patient = $this->createPatient(
            $context,
            'OWNER'
        );

        // Create.
        $createResponse = $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/clinical-records",
                [
                    'record_type' => 'visit',
                    'title' => 'Prima visita',
                    'anamnesis' => 'Anamnesi iniziale.',
                    'diagnosis' => 'Diagnosi iniziale.',
                    'notes' => 'Prima registrazione clinica.',
                    'clinical_findings' => 'Nessuna anomalia rilevante.',
                ]
            );

        $createResponse->assertCreated()
            ->assertJsonPath('record.patient_id', $patient->id)
            ->assertJsonPath('record.record_type', 'visit')
            ->assertJsonPath('record.anamnesis', 'Anamnesi iniziale.')
            ->assertJsonPath(
                'record.diagnosis',
                'Diagnosi iniziale.'
            );

        $recordId = (int) $createResponse->json('record.id');

        $this->assertDatabaseHas('clinical_records', [
            'id' => $recordId,
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'created_by' => $context['user']->id,
        ]);

        // List.
        $listResponse = $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/clinical-records"
            );

        $listResponse->assertOk()
            ->assertJsonCount(1, 'records.data')
            ->assertJsonPath(
                'records.data.0.title',
                'Prima visita'
            );

        // The list must not expose sensitive clinical contents.
        $listedRecord = $listResponse->json('records.data.0');

        $this->assertArrayNotHasKey(
            'anamnesis',
            $listedRecord
        );

        $this->assertArrayNotHasKey(
            'diagnosis',
            $listedRecord
        );

        // Show.
        $showResponse = $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/clinical-records/{$recordId}"
            );

        $showResponse->assertOk()
            ->assertJsonPath(
                'record.anamnesis',
                'Anamnesi iniziale.'
            );

        // Update.
        $updateResponse = $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/clinical-records/{$recordId}",
                [
                    'diagnosis' => 'Diagnosi aggiornata.',
                    'notes' => 'Nota clinica aggiornata.',
                ]
            );

        $updateResponse->assertOk()
            ->assertJsonPath(
                'record.diagnosis',
                'Diagnosi aggiornata.'
            )
            ->assertJsonPath(
                'record.notes',
                'Nota clinica aggiornata.'
            );

        $this->assertDatabaseHas('clinical_records', [
            'id' => $recordId,
            'diagnosis' => 'Diagnosi aggiornata.',
            'notes' => 'Nota clinica aggiornata.',
        ]);

        // Audit trail.
        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event' => 'clinical.records.created',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event' => 'clinical.records.listed',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event' => 'clinical.records.viewed',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event' => 'clinical.records.updated',
        ]);

        $this->assertSame(
            4,
            AuditLog::query()
                ->where('tenant_id', $context['tenant']->id)
                ->count()
        );
    }

    public function test_admin_without_clinical_permission_cannot_view_or_create_records(): void
    {
        $context = $this->createContext(
            'Admin',
            'admin',
            ['patients.view']
        );

        $patient = $this->createPatient(
            $context,
            'ADMIN'
        );

        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/clinical-records"
            )
            ->assertForbidden();

        $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/clinical-records",
                [
                    'record_type' => 'visit',
                    'title' => 'Accesso non autorizzato',
                ]
            )
            ->assertForbidden();

        $this->assertDatabaseCount('clinical_records', 0);
    }

    public function test_dentist_can_access_only_patients_in_own_scope(): void
    {
        $context = $this->createContext(
            'Dentist',
            'dentist',
            [
                'clinical.records.view',
                'clinical.records.create',
            ]
        );

        $dentist = Dentist::create([
            'tenant_id' => $context['tenant']->id,
            'tenant_user_id' => $context['membership']->id,
            'specialization' => 'Odontoiatria generale',
            'calendar_color' => '#8B5CF6',
            'is_active' => true,
        ]);

        $ownPatient = $this->createPatient(
            $context,
            'DENTISTOWN',
            $dentist->id
        );

        $otherPatient = $this->createPatient(
            $context,
            'DENTISTOTHER'
        );

        $ownRecord = $this->createRecord(
            $ownPatient,
            $context['user']
        );

        $this->createRecord(
            $otherPatient,
            $context['user']
        );

        // The dentist can read the assigned patient.
        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$ownPatient->id}/clinical-records/{$ownRecord->id}"
            )
            ->assertOk();

        // The dentist cannot read a patient outside their scope.
        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$otherPatient->id}/clinical-records"
            )
            ->assertNotFound();
    }

    public function test_user_cannot_access_patient_from_another_tenant(): void
    {
        $context = $this->createContext('TenantAlpha');

        $otherTenant = Tenant::create([
            'name' => 'Clinical Studio Beta',
            'slug' => 'clinical-studio-beta',
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $otherPatient = Patient::create([
            'tenant_id' => $otherTenant->id,
            'patient_number' => 'CLIN-BETA',
            'first_name' => 'Other',
            'last_name' => 'Tenant',
            'is_active' => true,
        ]);

        $response = $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$otherPatient->id}/clinical-records"
            );

        $response->assertNotFound();

        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_hygienist_without_record_permission_cannot_read_clinical_records(): void
    {
        $context = $this->createContext(
            'Hygienist',
            'hygienist',
            ['clinical.odontograms.view']
        );

        $dentist = Dentist::create([
            'tenant_id' => $context['tenant']->id,
            'tenant_user_id' => $context['membership']->id,
            'specialization' => 'Igiene dentale',
            'calendar_color' => '#06B6D4',
            'is_active' => true,
        ]);

        $patient = $this->createPatient(
            $context,
            'HYGIENIST',
            $dentist->id
        );

        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/clinical-records"
            )
            ->assertForbidden();
    }


    public function test_owner_can_view_clinical_directory_with_minimal_patient_data(): void
    {
        $context = $this->createContext(
            'DirectoryOwner',
            'owner',
            ['clinical.records.view']
        );

        $patient = $this->createPatient(
            $context,
            'DIRECTORY'
        );

        $this->createRecord(
            $patient,
            $context['user']
        );

        // A patient in another tenant must never appear in this directory.
        $otherTenant = Tenant::create([
            'name' => 'Directory External Studio',
            'slug' => 'directory-external-studio',
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        Patient::create([
            'tenant_id' => $otherTenant->id,
            'patient_number' => 'CLIN-DIRECTORY-EXTERNAL',
            'first_name' => 'External',
            'last_name' => 'Directory',
            'is_active' => true,
        ]);

        $response = $this->actingAs($context['user'])
            ->getJson('/api/clinical-records?search=DIRECTORY');

        $response->assertOk()
            ->assertJsonPath('patients.total', 1)
            ->assertJsonCount(1, 'patients.data')
            ->assertJsonPath(
                'patients.data.0.patient_number',
                'CLIN-DIRECTORY'
            )
            ->assertJsonPath(
                'patients.data.0.clinical_records_count',
                1
            );

        $row = $response->json('patients.data.0');

        $this->assertArrayNotHasKey('email', $row);
        $this->assertArrayNotHasKey('phone', $row);
        $this->assertArrayNotHasKey('address', $row);
        $this->assertArrayNotHasKey('date_of_birth', $row);
        $this->assertArrayNotHasKey('administrative_notes', $row);

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event' => 'clinical.records.directory_listed',
        ]);
    }

    public function test_dentist_directory_contains_only_patients_in_own_scope(): void
    {
        $context = $this->createContext(
            'DirectoryDentist',
            'dentist',
            ['clinical.records.view']
        );

        $dentist = Dentist::create([
            'tenant_id' => $context['tenant']->id,
            'tenant_user_id' => $context['membership']->id,
            'specialization' => 'Odontoiatria generale',
            'calendar_color' => '#8B5CF6',
            'is_active' => true,
        ]);

        $ownPatient = $this->createPatient(
            $context,
            'DIRECTORYOWN',
            $dentist->id
        );

        $this->createPatient(
            $context,
            'DIRECTORYOTHER'
        );

        $response = $this->actingAs($context['user'])
            ->getJson('/api/clinical-records');

        $response->assertOk()
            ->assertJsonCount(1, 'patients.data')
            ->assertJsonPath(
                'patients.data.0.id',
                $ownPatient->id
            )
            ->assertJsonPath(
                'patients.data.0.patient_number',
                'CLIN-DIRECTORYOWN'
            );
    }

    public function test_user_without_clinical_record_permission_cannot_open_directory(): void
    {
        $context = $this->createContext(
            'DirectoryAdmin',
            'admin',
            ['patients.view']
        );

        $this->actingAs($context['user'])
            ->getJson('/api/clinical-records')
            ->assertForbidden();

        $this->assertDatabaseMissing('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'event' => 'clinical.records.directory_listed',
        ]);
    }

}