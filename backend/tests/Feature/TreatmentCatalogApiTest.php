<?php

namespace Tests\Feature;

use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\Treatment;
use App\Models\TreatmentCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TreatmentCatalogApiTest extends TestCase
{
    use RefreshDatabase;

    private function createContext(
        string $suffix,
        array $permissions
    ): array {
        $tenant = Tenant::create([
            'name' => 'Treatment Studio ' . $suffix,
            'slug' => 'treatment-studio-' . strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => 'Owner ' . $suffix,
            'slug' => 'owner',
            'scope' => 'tenant',
            'description' => 'Treatment catalog test role.',
        ]);

        $user = User::create([
            'name' => 'Owner ' . $suffix,
            'email' => strtolower($suffix) . '@treatment-test.example',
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
                    'description' => 'Treatment catalog test permission.',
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

    public function test_owner_can_create_category_and_catalog_treatment(): void
    {
        $context = $this->createContext(
            'CatalogOwner',
            [
                'treatments.catalog.view',
                'treatments.catalog.manage',
                'treatments.categories.manage',
            ]
        );

        $categoryResponse = $this->actingAs($context['user'])
            ->postJson('/api/treatment-categories', [
                'name' => 'Conservativa',
                'description' => 'Trattamenti conservativi.',
            ]);

        $categoryResponse->assertCreated()
            ->assertJsonPath('category.name', 'Conservativa');

        $categoryId = (int) $categoryResponse->json('category.id');

        $treatmentPayload = [
            'category_id' => $categoryId,
            'code' => 'CONS-001',
            'name' => 'Otturazione composita',
            'description' => 'Otturazione dimostrativa.',
            'duration_minutes' => 45,
            'price' => 75.00,
        ];

        $createResponse = $this->actingAs($context['user'])
            ->postJson('/api/treatments', $treatmentPayload);

        $createResponse->assertCreated()
            ->assertJsonPath('treatment.code', 'CONS-001')
            ->assertJsonPath('treatment.name', 'Otturazione composita')
            ->assertJsonPath('treatment.duration_minutes', 45);

        $treatmentId = (int) $createResponse->json('treatment.id');

        $this->assertDatabaseHas('treatments', [
            'id' => $treatmentId,
            'tenant_id' => $context['tenant']->id,
            'category_id' => $categoryId,
            'code' => 'CONS-001',
            'is_active' => true,
        ]);

        $this->actingAs($context['user'])
            ->getJson('/api/treatments')
            ->assertOk()
            ->assertJsonFragment([
                'code' => 'CONS-001',
                'name' => 'Otturazione composita',
            ]);

        $updatePayload = [
            ...$treatmentPayload,
            'price' => 85.00,
        ];

        $this->actingAs($context['user'])
            ->putJson(
                "/api/treatments/{$treatmentId}",
                $updatePayload
            )
            ->assertOk();

        $this->assertDatabaseHas('treatments', [
            'id' => $treatmentId,
            'tenant_id' => $context['tenant']->id,
            'price' => '85.00',
        ]);

        // Il codice deve essere univoco all'interno dello stesso studio.
        $this->actingAs($context['user'])
            ->postJson('/api/treatments', [
                ...$treatmentPayload,
                'name' => 'Trattamento duplicato',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('code');
    }

    public function test_catalog_mutations_require_the_correct_permissions(): void
    {
        $context = $this->createContext(
            'CatalogRestricted',
            [
                'treatments.catalog.view',
            ]
        );

        // L'utente non può creare categorie.
        $this->actingAs($context['user'])
            ->postJson('/api/treatment-categories', [
                'name' => 'Categoria non autorizzata',
            ])
            ->assertForbidden();

        // L'utente non può creare trattamenti.
        $this->actingAs($context['user'])
            ->postJson('/api/treatments', [
                'code' => 'NO-PERMISSION',
                'name' => 'Trattamento non autorizzato',
                'duration_minutes' => 30,
                'price' => 50,
            ])
            ->assertForbidden();

        $this->assertDatabaseCount('treatment_categories', 0);
        $this->assertDatabaseCount('treatments', 0);

        // Creiamo risorse appartenenti allo studio per verificare
        // anche i permessi di modifica e disattivazione.
        $category = TreatmentCategory::create([
            'tenant_id' => $context['tenant']->id,
            'name' => 'Categoria protetta',
            'slug' => 'categoria-protetta',
            'is_active' => true,
        ]);

        $treatment = Treatment::create([
            'tenant_id' => $context['tenant']->id,
            'category_id' => $category->id,
            'code' => 'PROTECTED-001',
            'name' => 'Prestazione protetta',
            'duration_minutes' => 30,
            'price' => 50,
            'is_active' => true,
        ]);

        // Modifica categoria senza permesso.
        $this->actingAs($context['user'])
            ->putJson("/api/treatment-categories/{$category->id}", [
                'name' => 'Modifica non autorizzata',
            ])
            ->assertForbidden();

        // Disattivazione categoria senza permesso.
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/treatment-categories/{$category->id}/status",
                ['is_active' => false]
            )
            ->assertForbidden();

        // Modifica trattamento senza permesso.
        $this->actingAs($context['user'])
            ->putJson("/api/treatments/{$treatment->id}", [
                'name' => 'Modifica non autorizzata',
            ])
            ->assertForbidden();

        // Disattivazione trattamento senza permesso.
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/treatments/{$treatment->id}/status",
                ['is_active' => false]
            )
            ->assertForbidden();

        // Verifichiamo che nessuna modifica non autorizzata sia avvenuta.
        $this->assertDatabaseHas('treatment_categories', [
            'id' => $category->id,
            'name' => 'Categoria protetta',
            'is_active' => true,
        ]);

        $this->assertDatabaseHas('treatments', [
            'id' => $treatment->id,
            'name' => 'Prestazione protetta',
            'is_active' => true,
        ]);
    }

    public function test_catalog_cannot_access_or_modify_resources_from_another_tenant(): void
    {
        $context = $this->createContext(
            'CatalogIsolationAlpha',
            [
                'treatments.catalog.view',
                'treatments.catalog.manage',
                'treatments.categories.manage',
            ]
        );

        $otherTenant = Tenant::create([
            'name' => 'Other Treatment Studio',
            'slug' => 'other-treatment-studio',
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $otherCategory = TreatmentCategory::create([
            'tenant_id' => $otherTenant->id,
            'name' => 'Categoria esterna',
            'slug' => 'categoria-esterna',
            'description' => null,
            'is_active' => true,
        ]);

        $otherTreatment = Treatment::create([
            'tenant_id' => $otherTenant->id,
            'category_id' => $otherCategory->id,
            'code' => 'OTHER-001',
            'name' => 'Prestazione altro studio',
            'description' => 'Dato di un altro tenant.',
            'duration_minutes' => 45,
            'price' => 90,
            'is_active' => true,
        ]);

        // Le categorie dell'altro studio non devono apparire.
        $this->actingAs($context['user'])
            ->getJson('/api/treatment-categories')
            ->assertOk()
            ->assertJsonMissing([
                'name' => 'Categoria esterna',
            ]);

        // I trattamenti dell'altro studio non devono apparire.
        $this->actingAs($context['user'])
            ->getJson('/api/treatments')
            ->assertOk()
            ->assertJsonMissing([
                'code' => 'OTHER-001',
            ]);

        // Non è possibile modificare il trattamento esterno.
        $this->actingAs($context['user'])
            ->putJson("/api/treatments/{$otherTreatment->id}", [
                'name' => 'Tentativo di modifica',
            ])
            ->assertNotFound();

        // Non è possibile disattivare il trattamento esterno.
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/treatments/{$otherTreatment->id}/status",
                ['is_active' => false]
            )
            ->assertNotFound();

        // Non è possibile modificare la categoria esterna.
        $this->actingAs($context['user'])
            ->putJson("/api/treatment-categories/{$otherCategory->id}", [
                'name' => 'Tentativo di modifica',
            ])
            ->assertNotFound();

        // Non è possibile disattivare la categoria esterna.
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/treatment-categories/{$otherCategory->id}/status",
                ['is_active' => false]
            )
            ->assertNotFound();

        // Non è possibile associare una categoria di un altro studio
        // a un nuovo trattamento.
        $this->actingAs($context['user'])
            ->postJson('/api/treatments', [
                'category_id' => $otherCategory->id,
                'code' => 'ALPHA-001',
                'name' => 'Prestazione non valida',
                'duration_minutes' => 30,
                'price' => 50,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('category_id');

        // Verifichiamo che le risorse esterne siano rimaste inalterate.
        $this->assertDatabaseHas('treatment_categories', [
            'id' => $otherCategory->id,
            'tenant_id' => $otherTenant->id,
            'name' => 'Categoria esterna',
            'is_active' => true,
        ]);

        $this->assertDatabaseHas('treatments', [
            'id' => $otherTreatment->id,
            'tenant_id' => $otherTenant->id,
            'name' => 'Prestazione altro studio',
            'is_active' => true,
        ]);
    }
}