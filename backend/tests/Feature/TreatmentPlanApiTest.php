<?php

namespace Tests\Feature;

use App\Models\Patient;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\Treatment;
use App\Models\TreatmentPlan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TreatmentPlanApiTest extends TestCase
{
    use RefreshDatabase;

    private function createContext(string $suffix): array
    {
        $tenant = Tenant::create([
            'name' => 'Treatment Plan Studio ' . $suffix,
            'slug' => 'treatment-plan-studio-' . strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => 'Owner ' . $suffix,
            'slug' => 'owner',
            'scope' => 'tenant',
            'description' => 'Treatment plan test role.',
        ]);

        $user = User::create([
            'name' => 'Owner ' . $suffix,
            'email' => strtolower($suffix) . '@treatment-plan-test.example',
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

        $permissions = [
            'treatment-plans.view',
            'treatment-plans.create',
            'treatment-plans.update',
            'clinical.treatments.view',
            'clinical.treatments.create',
            'clinical.treatments.update',
        ];

        foreach ($permissions as $slug) {
            $permission = Permission::firstOrCreate(
                ['slug' => $slug],
                [
                    'name' => $slug,
                    'scope' => 'tenant',
                    'description' => 'Treatment plan test permission.',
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
            'patient_number' => 'TP-' . strtoupper($suffix),
            'first_name' => 'Patient',
            'last_name' => $suffix,
            'is_active' => true,
        ]);
    }

    private function createCatalogTreatment(
        array $context
    ): Treatment {
        return Treatment::create([
            'tenant_id' => $context['tenant']->id,
            'code' => 'PLAN-TRT-001',
            'name' => 'Otturazione composita',
            'description' => 'Trattamento dimostrativo per il piano.',
            'duration_minutes' => 45,
            'price' => 75.00,
            'is_active' => true,
        ]);
    }

    public function test_owner_can_create_plan_and_track_its_treatment_lifecycle(): void
    {
        $context = $this->createContext('PlanLifecycle');

        $patient = $this->createPatient(
            $context,
            'LIFECYCLE'
        );

        $treatment = $this->createCatalogTreatment($context);

        $createResponse = $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/treatment-plans",
                [
                    'title' => 'Piano conservativo',
                    'notes' => 'Piano dimostrativo.',
                    'items' => [
                        [
                            'treatment_id' => $treatment->id,
                            'quantity' => 2,
                            'planned_date' => now()->addDays(3)->toDateString(),
                            'description' => 'Trattamento previsto.',
                            'clinical_notes' => 'Nota clinica dimostrativa.',
                        ],
                    ],
                ]
            );

        $createResponse->assertCreated()
            ->assertJsonPath('plan.title', 'Piano conservativo')
            ->assertJsonPath('plan.status', 'draft')
            ->assertJsonCount(1, 'plan.items')
            ->assertJsonPath('plan.items.0.quantity', 2)
            ->assertJsonPath('plan.items.0.duration_minutes', 90)
            ->assertJsonPath('plan.items.0.total_price', '150.00');

        $planId = (int) $createResponse->json('plan.id');
        $itemId = (int) $createResponse->json('plan.items.0.id');

        $this->assertDatabaseHas('treatment_plans', [
            'id' => $planId,
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'status' => 'draft',
        ]);

        $this->assertDatabaseHas('patient_treatments', [
            'id' => $itemId,
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'treatment_id' => $treatment->id,
            'treatment_plan_id' => $planId,
            'position' => 1,
            'quantity' => 2,
            'unit_price' => '75.00',
            'total_price' => '150.00',
        ]);

        // Il piano passa da bozza a proposto.
        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatment-plans/{$planId}",
                ['status' => 'proposed']
            )
            ->assertOk()
            ->assertJsonPath('plan.status', 'proposed');

        // Il piano viene approvato.
        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatment-plans/{$planId}",
                ['status' => 'approved']
            )
            ->assertOk()
            ->assertJsonPath('plan.status', 'approved');

        // Il singolo trattamento viene approvato.
        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatments/{$itemId}",
                ['status' => 'approved']
            )
            ->assertOk()
            ->assertJsonPath('treatment.status', 'approved');

        // Il trattamento inizia: il piano deve passare automaticamente
        // allo stato in_progress.
        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatments/{$itemId}",
                ['status' => 'in_progress']
            )
            ->assertOk()
            ->assertJsonPath('treatment.status', 'in_progress');

        $this->assertDatabaseHas('treatment_plans', [
            'id' => $planId,
            'status' => 'in_progress',
        ]);

        // Il trattamento viene completato: anche il piano deve completarsi.
        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatments/{$itemId}",
                ['status' => 'completed']
            )
            ->assertOk()
            ->assertJsonPath('treatment.status', 'completed');

        $this->assertDatabaseHas('treatment_plans', [
            'id' => $planId,
            'status' => 'completed',
        ]);

        $plan = TreatmentPlan::findOrFail($planId);

        $this->assertNotNull($plan->started_at);
        $this->assertNotNull($plan->completed_at);

        $this->actingAs($context['user'])
            ->getJson(
                "/api/patients/{$patient->id}/treatment-plans/{$planId}"
            )
            ->assertOk()
            ->assertJsonPath('plan.status', 'completed')
            ->assertJsonPath('plan.items.0.status', 'completed');

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'event' => 'treatment-plans.created',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'tenant_id' => $context['tenant']->id,
            'event' => 'treatment-plans.updated',
        ]);
    }

    public function test_plan_cannot_be_completed_while_treatments_are_pending(): void
    {
        $context = $this->createContext('PlanPending');

        $patient = $this->createPatient(
            $context,
            'PENDING'
        );

        $treatment = $this->createCatalogTreatment($context);

        $createResponse = $this->actingAs($context['user'])
            ->postJson(
                "/api/patients/{$patient->id}/treatment-plans",
                [
                    'title' => 'Piano non completato',
                    'items' => [
                        [
                            'treatment_id' => $treatment->id,
                            'quantity' => 1,
                        ],
                    ],
                ]
            );

        $createResponse->assertCreated();

        $planId = (int) $createResponse->json('plan.id');

        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatment-plans/{$planId}",
                ['status' => 'proposed']
            )
            ->assertOk();

        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatment-plans/{$planId}",
                ['status' => 'approved']
            )
            ->assertOk();

        $this->actingAs($context['user'])
            ->putJson(
                "/api/patients/{$patient->id}/treatment-plans/{$planId}",
                ['status' => 'completed']
            )
            ->assertUnprocessable();

        $this->assertDatabaseHas('treatment_plans', [
            'id' => $planId,
            'status' => 'approved',
        ]);
    }

    public function test_treatment_plans_are_isolated_by_tenant_and_patient(): void
{
    $context = $this->createContext('PlanIsolation');

    $patient = $this->createPatient(
        $context,
        'ISOLATION'
    );

    $anotherPatient = $this->createPatient(
        $context,
        'OTHER-PATIENT'
    );

    // Piano dello stesso studio, ma appartenente a un altro paziente.
    $anotherPatientPlan = TreatmentPlan::create([
        'tenant_id' => $context['tenant']->id,
        'patient_id' => $anotherPatient->id,
        'dentist_id' => null,
        'plan_number' => 'PT-000001',
        'title' => 'Piano altro paziente',
        'status' => 'draft',
        'notes' => null,
        'created_by' => $context['user']->id,
    ]);

    // Creiamo un secondo studio.
    $otherTenant = Tenant::create([
        'name' => 'Foreign Treatment Studio',
        'slug' => 'foreign-treatment-studio',
        'status' => 'active',
        'timezone' => 'Europe/Madrid',
        'currency' => 'EUR',
    ]);

    $otherPatient = Patient::create([
        'tenant_id' => $otherTenant->id,
        'patient_number' => 'TP-FOREIGN',
        'first_name' => 'Foreign',
        'last_name' => 'Patient',
        'is_active' => true,
    ]);

    $otherTreatment = Treatment::create([
        'tenant_id' => $otherTenant->id,
        'code' => 'FOREIGN-001',
        'name' => 'Prestazione altro studio',
        'description' => null,
        'duration_minutes' => 30,
        'price' => 60,
        'is_active' => true,
    ]);

    $foreignPlan = TreatmentPlan::create([
        'tenant_id' => $otherTenant->id,
        'patient_id' => $otherPatient->id,
        'dentist_id' => null,
        'plan_number' => 'PT-000001',
        'title' => 'Piano altro studio',
        'status' => 'draft',
        'notes' => null,
        'created_by' => $context['user']->id,
    ]);

    // L'elenco del paziente non deve esporre piani altrui.
    $this->actingAs($context['user'])
        ->getJson(
            "/api/patients/{$patient->id}/treatment-plans"
        )
        ->assertOk()
        ->assertJsonMissing([
            'title' => 'Piano altro paziente',
        ])
        ->assertJsonMissing([
            'title' => 'Piano altro studio',
        ]);

    // Non possiamo consultare il piano di un altro paziente
    // dello stesso studio.
    $this->actingAs($context['user'])
        ->getJson(
            "/api/patients/{$patient->id}/treatment-plans/{$anotherPatientPlan->id}"
        )
        ->assertNotFound();

    // Non possiamo consultare il piano appartenente a un altro tenant.
    $this->actingAs($context['user'])
        ->getJson(
            "/api/patients/{$patient->id}/treatment-plans/{$foreignPlan->id}"
        )
        ->assertNotFound();

    // Non possiamo modificare il piano di un altro tenant.
    $this->actingAs($context['user'])
        ->putJson(
            "/api/patients/{$patient->id}/treatment-plans/{$foreignPlan->id}",
            ['title' => 'Modifica non autorizzata']
        )
        ->assertNotFound();

    // Non possiamo consultare direttamente il paziente di un altro tenant.
    $this->actingAs($context['user'])
        ->getJson(
            "/api/patients/{$otherPatient->id}/treatment-plans"
        )
        ->assertNotFound();

    // Non possiamo creare un piano usando un trattamento
    // appartenente a un altro studio.
    $this->actingAs($context['user'])
        ->postJson(
            "/api/patients/{$patient->id}/treatment-plans",
            [
                'title' => 'Piano con trattamento esterno',
                'items' => [
                    [
                        'treatment_id' => $otherTreatment->id,
                        'quantity' => 1,
                    ],
                ],
            ]
        )
        ->assertUnprocessable()
        ->assertJsonValidationErrors('items.0.treatment_id');

    $this->assertDatabaseMissing('treatment_plans', [
        'tenant_id' => $context['tenant']->id,
        'title' => 'Piano con trattamento esterno',
    ]);
}
}