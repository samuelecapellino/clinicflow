<?php

namespace Tests\Feature;

use App\Models\Dentist;
use App\Models\Odontogram;
use App\Models\Patient;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\Treatment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class OdontogramTreatmentApiTest extends TestCase
{
    use RefreshDatabase;

    private function createContext(
        string $suffix,
        string $roleSlug = 'owner',
        array $permissions = [
            'clinical.odontograms.view',
            'clinical.odontograms.manage',
            'clinical.treatments.view',
            'clinical.treatments.create',
            'clinical.treatments.update',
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

    private function createProfessional(
        array $context
    ): Dentist {
        return Dentist::create([
            'tenant_id' => $context['tenant']->id,
            'tenant_user_id' => $context['membership']->id,
            'specialization' => 'Odontoiatria generale',
            'calendar_color' => '#8B5CF6',
            'is_active' => true,
        ]);
    }

    private function createPatient(
        array $context,
        string $suffix,
        ?int $dentistId = null
    ): Patient {
        return Patient::create([
            'tenant_id' => $context['tenant']->id,
            'reference_dentist_id' => $dentistId,
            'patient_number' => 'OT-' . strtoupper($suffix),
            'first_name' => 'Patient',
            'last_name' => $suffix,
            'is_active' => true,
        ]);
    }

    private function chartPayload(): array
    {
        return [
            'chart_data' => [
                '11' => [
                    'condition' => 'healthy',
                    'surfaces' => [],
                    'notes' => null,
                ],
                '16' => [
                    'condition' => 'caries',
                    'surfaces' => ['occlusal', 'mesial'],
                    'notes' => 'Lesione da valutare.',
                ],
                '21' => [
                    'condition' => 'filling',
                    'surfaces' => ['distal'],
                    'notes' => null,
                ],
            ],
            'notes' => 'Rilevazione dimostrativa.',
        ];
    }

    private function createCatalogTreatment(
        array $context
    ): Treatment {
        return Treatment::create([
            'tenant_id' => $context['tenant']->id,
            'code' => 'TRT-CLINICAL',
            'name' => 'Otturazione composita',
            'description' => 'Trattamento dimostrativo.',
            'duration_minutes' => 45,
            'price' => 75,
            'is_active' => true,
        ]);
    }

    public function test_owner_can_save_and_consult_odontogram_snapshots(): void
    {
        $context = $this->createContext('OdontogramOwner');

        $patient = $this->createPatient(
            $context,
            'ODONTO'
        );

        $firstResponse = $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/odontograms",
                $this->chartPayload()
            );

        $firstResponse->assertCreated()
            ->assertJsonPath(
                'odontogram.chart_data.11.condition',
                'healthy'
            )
            ->assertJsonPath(
                'odontogram.chart_data.16.condition',
                'caries'
            )
            ->assertJsonPath(
                'odontogram.schema_version',
                1
            );

        $firstId = (int) $firstResponse->json('odontogram.id');

        $secondPayload = $this->chartPayload();
        $secondPayload['chart_data']['16']['condition'] = 'filling';

        $secondResponse = $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/odontograms",
                $secondPayload
            );

        $secondResponse->assertCreated()
            ->assertJsonPath(
                'odontogram.chart_data.16.condition',
                'filling'
            );

        $secondId = (int) $secondResponse->json('odontogram.id');

        $this->assertNotSame($firstId, $secondId);

        // The first snapshot must remain unchanged.
        $this->assertDatabaseHas('odontograms', [
            'id' => $firstId,
            'patient_id' => $patient->id,
        ]);

        $this->assertSame(
            'caries',
            Odontogram::findOrFail($firstId)
                ->chart_data['16']['condition']
        );

        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/odontograms"
            )
            ->assertOk()
            ->assertJsonCount(2, 'odontograms.data');

        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/odontograms/{$firstId}"
            )
            ->assertOk()
            ->assertJsonPath(
                'odontogram.chart_data.16.condition',
                'caries'
            );

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'event' => 'clinical.odontograms.created',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'event' => 'clinical.odontograms.viewed',
        ]);
    }

    public function test_odontogram_rejects_invalid_fdi_tooth_numbers(): void
    {
        $context = $this->createContext('InvalidTooth');

        $patient = $this->createPatient(
            $context,
            'INVALID'
        );

        $payload = $this->chartPayload();

        $payload['chart_data']['99'] = [
            'condition' => 'healthy',
            'surfaces' => [],
        ];

        $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/odontograms",
                $payload
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('chart_data');

        $this->assertDatabaseCount('odontograms', 0);
    }

    public function test_hygienist_can_manage_odontogram_within_own_patient_scope(): void
    {
        $context = $this->createContext(
            'HygienistOdontogram',
            'hygienist',
            [
                'clinical.odontograms.view',
                'clinical.odontograms.manage',
            ]
        );

        $dentist = $this->createProfessional($context);

        $ownPatient = $this->createPatient(
            $context,
            'HYGIENISTOWN',
            $dentist->id
        );

        $otherPatient = $this->createPatient(
            $context,
            'HYGIENISTOTHER'
        );

        $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$ownPatient->id}/odontograms",
                $this->chartPayload()
            )
            ->assertCreated();

        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$otherPatient->id}/odontograms"
            )
            ->assertNotFound();

        $this->assertDatabaseCount('odontograms', 1);
    }

    public function test_user_cannot_consult_odontogram_from_another_tenant(): void
    {
        $context = $this->createContext('OdontoTenantAlpha');

        $otherTenant = Tenant::create([
            'name' => 'Other Clinical Studio',
            'slug' => 'other-clinical-studio',
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $otherPatient = Patient::create([
            'tenant_id' => $otherTenant->id,
            'patient_number' => 'OT-OTHER-TENANT',
            'first_name' => 'Other',
            'last_name' => 'Tenant',
            'is_active' => true,
        ]);

        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$otherPatient->id}/odontograms"
            )
            ->assertNotFound();

        $this->assertDatabaseCount('audit_logs', 0);
    }

    public function test_owner_can_create_treatment_with_price_snapshot_and_complete_lifecycle(): void
    {
        $context = $this->createContext('TreatmentOwner');

        $patient = $this->createPatient(
            $context,
            'TREATMENT'
        );

        $catalogTreatment = $this->createCatalogTreatment(
            $context
        );

        $createResponse = $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/treatments",
                [
                    'treatment_id' => $catalogTreatment->id,
                    'quantity' => 2,
                    'planned_date' => now()->addDays(3)->toDateString(),
                    'clinical_notes' => 'Nota dimostrativa.',
                ]
            );

        $createResponse->assertCreated()
            ->assertJsonPath('treatment.name', 'Otturazione composita')
            ->assertJsonPath('treatment.quantity', 2)
            ->assertJsonPath('treatment.duration_minutes', 90)
            ->assertJsonPath('treatment.total_price', '150.00')
            ->assertJsonPath('treatment.status', 'planned');

        $treatmentId = (int) $createResponse->json('treatment.id');

        $this->assertDatabaseHas('patient_treatments', [
            'id' => $treatmentId,
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'treatment_id' => $catalogTreatment->id,
            'quantity' => 2,
            'duration_minutes' => 90,
            'unit_price' => '75.00',
            'total_price' => '150.00',
        ]);

        // Planned -> approved.
        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatments/{$treatmentId}",
                ['status' => 'approved']
            )
            ->assertOk()
            ->assertJsonPath('treatment.status', 'approved');

        // Approved -> in progress.
        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatments/{$treatmentId}",
                ['status' => 'in_progress']
            )
            ->assertOk()
            ->assertJsonPath('treatment.status', 'in_progress');

        // In progress -> completed.
        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatments/{$treatmentId}",
                ['status' => 'completed']
            )
            ->assertOk()
            ->assertJsonPath('treatment.status', 'completed');

        $this->assertDatabaseMissing('patient_treatments', [
            'id' => $treatmentId,
            'started_at' => null,
        ]);

        $this->assertDatabaseMissing('patient_treatments', [
            'id' => $treatmentId,
            'completed_at' => null,
        ]);

        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/treatments"
            )
            ->assertOk()
            ->assertJsonCount(1, 'treatments.data');

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'event' => 'clinical.treatments.created',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'event' => 'clinical.treatments.updated',
        ]);
    }

    public function test_invalid_treatment_status_transition_is_rejected(): void
    {
        $context = $this->createContext('InvalidTransition');

        $patient = $this->createPatient(
            $context,
            'TRANSITION'
        );

        $catalogTreatment = $this->createCatalogTreatment(
            $context
        );

        $createResponse = $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/treatments",
                [
                    'treatment_id' => $catalogTreatment->id,
                    'quantity' => 1,
                ]
            );

        $createResponse->assertCreated();

        $treatmentId = (int) $createResponse->json('treatment.id');

        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatments/{$treatmentId}",
                ['status' => 'completed']
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('status');

        $this->assertDatabaseHas('patient_treatments', [
            'id' => $treatmentId,
            'status' => 'planned',
            'started_at' => null,
            'completed_at' => null,
        ]);
    }

    public function test_admin_without_clinical_permissions_cannot_access_odontograms_or_treatments(): void
    {
        $context = $this->createContext(
            'ClinicalAdmin',
            'admin',
            ['patients.view']
        );

        $patient = $this->createPatient(
            $context,
            'ADMIN'
        );

        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/odontograms"
            )
            ->assertForbidden();

        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/treatments"
            )
            ->assertForbidden();

        $this->assertDatabaseCount('odontograms', 0);
        $this->assertDatabaseCount('patient_treatments', 0);
    }
}