<?php

namespace Tests\Feature;

use App\Models\InventoryCategory;
use App\Models\InventoryItem;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class InventoryApiTest extends TestCase
{
    use RefreshDatabase;

    private const PERMISSIONS = [
        'inventory.view',
        'inventory.items.create',
        'inventory.items.update',
        'inventory.items.status.update',
        'inventory.categories.manage',
        'inventory.movements.view',
        'inventory.movements.create',
    ];

    private function createContext(
        string $suffix,
        ?array $permissions = null
    ): array {
        $slug = Str::slug($suffix);

        $tenant = Tenant::create([
            'name' => 'Inventory Studio '.$suffix,
            'slug' => 'inventory-studio-'.$slug,
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => 'Inventory Owner '.$suffix,
            'slug' => 'inventory-owner-'.$slug,
            'scope' => 'tenant',
            'description' => 'Inventory API test role.',
        ]);

        $user = User::create([
            'name' => 'Inventory Owner '.$suffix,
            'email' => $slug.'@inventory-test.example',
            'password' => 'ClinicFlow-Test-2027!',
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

        foreach ($permissions ?? self::PERMISSIONS as $permissionSlug) {
            $permission = Permission::firstOrCreate(
                ['slug' => $permissionSlug],
                [
                    'name' => Str::headline($permissionSlug),
                    'scope' => 'tenant',
                    'description' => 'Inventory API test permission.',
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

    private function createCategory(
        array $context,
        string $suffix
    ): InventoryCategory {
        return InventoryCategory::create([
            'tenant_id' => $context['tenant']->id,
            'name' => 'Categoria '.$suffix,
            'description' => 'Categoria di test.',
            'is_active' => true,
        ]);
    }

    private function createItem(
        array $context,
        string $suffix,
        array $overrides = []
    ): InventoryItem {
        return InventoryItem::create(array_merge([
            'tenant_id' => $context['tenant']->id,
            'category_id' => null,
            'code' => 'ITEM-'.strtoupper($suffix),
            'name' => 'Prodotto '.$suffix,
            'description' => 'Prodotto di test.',
            'unit' => 'unit',
            'current_stock' => '10.000',
            'minimum_stock' => '2.000',
            'unit_cost' => '2.50',
            'supplier_name' => 'Fornitore Test',
            'supplier_reference' => 'SUP-001',
            'expiration_date' => null,
            'batch_number' => null,
            'is_active' => true,
        ], $overrides));
    }

    public function test_owner_can_manage_inventory_categories_and_categories_are_tenant_scoped(): void
    {
        $context = $this->createContext('CategoryAlpha');
        $otherContext = $this->createContext('CategoryBeta');

        $this->createCategory($context, 'Existing');
        $foreignCategory = $this->createCategory(
            $otherContext,
            'Foreign'
        );

        $this->actingAs($context['user'])
            ->getJson('/api/inventory/categories')
            ->assertOk()
            ->assertJsonCount(1, 'categories');

        $response = $this->actingAs($context['user'])
            ->postJson('/api/inventory/categories', [
                'name' => 'Materiali odontoiatrici',
                'description' => 'Materiali utilizzati nelle prestazioni.',
            ]);

        $response->assertCreated()
            ->assertJsonPath(
                'category.name',
                'Materiali odontoiatrici'
            )
            ->assertJsonPath('category.is_active', true);

        $categoryId = $response->json('category.id');

        $this->actingAs($context['user'])
            ->putJson('/api/inventory/categories/'.$categoryId, [
                'name' => 'Materiali clinici',
                'description' => 'Materiali clinici dello studio.',
            ])
            ->assertOk()
            ->assertJsonPath(
                'category.name',
                'Materiali clinici'
            );

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/inventory/categories/'.$categoryId.'/status',
                ['is_active' => false]
            )
            ->assertOk()
            ->assertJsonPath('category.is_active', false);

        $this->actingAs($context['user'])
            ->postJson('/api/inventory/categories', [
                'name' => 'Categoria Existing',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);

        // A tenant cannot associate a product with another tenant's category.
        $this->actingAs($context['user'])
            ->postJson('/api/inventory/items', [
                'category_id' => $foreignCategory->id,
                'code' => 'FOREIGN-CATEGORY',
                'name' => 'Prodotto con categoria esterna',
                'unit' => 'unit',
                'minimum_stock' => 0,
                'unit_cost' => 1,
                'initial_stock' => 0,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['category_id']);

        $this->assertDatabaseHas('inventory_categories', [
            'id' => $categoryId,
            'tenant_id' => $context['tenant']->id,
            'is_active' => false,
        ]);

        $this->assertDatabaseMissing('inventory_categories', [
            'tenant_id' => $context['tenant']->id,
            'name' => 'Categoria Foreign',
        ]);
    }

    public function test_owner_can_create_item_with_initial_stock_and_view_inventory_summary(): void
    {
        $context = $this->createContext('InitialStock');
        $category = $this->createCategory($context, 'Materials');

        $response = $this->actingAs($context['user'])
            ->postJson('/api/inventory/items', [
                'category_id' => $category->id,
                'code' => 'GLOVE-001',
                'name' => 'Guanti monouso',
                'description' => 'Guanti monouso per uso clinico.',
                'unit' => 'box',
                'minimum_stock' => 5,
                'unit_cost' => 2.50,
                'supplier_name' => 'Dental Supply',
                'supplier_reference' => 'DS-100',
                'expiration_date' => null,
                'batch_number' => 'LOT-001',
                'initial_stock' => 10,
            ]);

        $response->assertCreated()
            ->assertJsonPath('item.code', 'GLOVE-001')
            ->assertJsonPath('item.current_stock', '10.000')
            ->assertJsonPath('item.category.id', $category->id)
            ->assertJsonPath('item.movements_count', 1);

        $itemId = $response->json('item.id');

        $this->assertDatabaseHas('inventory_items', [
            'id' => $itemId,
            'tenant_id' => $context['tenant']->id,
            'current_stock' => '10.000',
            'minimum_stock' => '5.000',
        ]);

        $this->assertDatabaseHas('stock_movements', [
            'tenant_id' => $context['tenant']->id,
            'inventory_item_id' => $itemId,
            'type' => 'initial_stock',
            'quantity' => '10.000',
            'created_by' => $context['user']->id,
        ]);

        // Create a second product below its minimum stock.
        $lowStockItem = $this->createItem(
            $context,
            'LOW',
            [
                'current_stock' => '4.000',
                'minimum_stock' => '5.000',
                'unit_cost' => '1.00',
            ]
        );

        $summaryResponse = $this->actingAs($context['user'])
            ->getJson('/api/inventory/summary');

        $summaryResponse->assertOk()
            ->assertJsonPath('summary.total_items', 2)
            ->assertJsonPath('summary.low_stock_items', 1)
            ->assertJsonPath('summary.out_of_stock_items', 0);

        $this->assertEquals(
            29.0,
            (float) $summaryResponse->json('summary.inventory_value')
        );

        $this->actingAs($context['user'])
            ->getJson('/api/inventory/items?stock_status=low_stock')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $lowStockItem->id);

        $this->actingAs($context['user'])
            ->getJson('/api/inventory/items?search=GLOVE-001')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $itemId);
    }

    public function test_stock_movements_update_stock_and_preserve_movement_history(): void
    {
        $context = $this->createContext('Movements');

        $item = $this->createItem(
            $context,
            'MOVEMENTS',
            [
                'current_stock' => '10.000',
                'minimum_stock' => '2.000',
                'unit_cost' => '2.50',
            ]
        );

        // Purchase: +5 units, and update the latest acquisition cost.
        $this->actingAs($context['user'])
            ->postJson(
                '/api/inventory/items/'.$item->id.'/movements',
                [
                    'type' => 'purchase',
                    'quantity' => 5,
                    'unit_cost' => 3.00,
                    'reference' => 'PO-001',
                    'notes' => 'Primo acquisto di test.',
                ]
            )
            ->assertCreated()
            ->assertJsonPath('movement.type', 'purchase');

        $this->assertDatabaseHas('inventory_items', [
            'id' => $item->id,
            'current_stock' => '15.000',
            'unit_cost' => '3.00',
        ]);

        // Usage: -2 units.
        $this->actingAs($context['user'])
            ->postJson(
                '/api/inventory/items/'.$item->id.'/movements',
                [
                    'type' => 'usage',
                    'quantity' => 2,
                    'reference' => 'USE-001',
                ]
            )
            ->assertCreated();

        // Return: +1 unit.
        $this->actingAs($context['user'])
            ->postJson(
                '/api/inventory/items/'.$item->id.'/movements',
                [
                    'type' => 'return',
                    'quantity' => 1,
                    'reference' => 'RET-001',
                ]
            )
            ->assertCreated();

        // Positive adjustment: +0.500 units.
        $this->actingAs($context['user'])
            ->postJson(
                '/api/inventory/items/'.$item->id.'/movements',
                [
                    'type' => 'adjustment_in',
                    'quantity' => 0.5,
                    'reference' => 'ADJ-IN-001',
                ]
            )
            ->assertCreated();

        // Negative adjustment: -3.500 units.
        $this->actingAs($context['user'])
            ->postJson(
                '/api/inventory/items/'.$item->id.'/movements',
                [
                    'type' => 'adjustment_out',
                    'quantity' => 3.5,
                    'reference' => 'ADJ-OUT-001',
                ]
            )
            ->assertCreated();

        $this->assertDatabaseHas('inventory_items', [
            'id' => $item->id,
            'current_stock' => '11.000',
        ]);

        $this->assertDatabaseCount('stock_movements', 5);

        // A movement cannot reduce stock below zero.
        $this->actingAs($context['user'])
            ->postJson(
                '/api/inventory/items/'.$item->id.'/movements',
                [
                    'type' => 'usage',
                    'quantity' => 12,
                ]
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity']);

        $this->assertDatabaseHas('inventory_items', [
            'id' => $item->id,
            'current_stock' => '11.000',
        ]);

        // Only valid movements are retained in the history.
        $this->assertDatabaseCount('stock_movements', 5);

        $this->actingAs($context['user'])
            ->getJson('/api/inventory/movements?type=usage')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath(
                'data.0.inventory_item.id',
                $item->id
            );

        $this->actingAs($context['user'])
            ->getJson(
                '/api/inventory/items/'.$item->id
            )
            ->assertOk()
            ->assertJsonPath('item.current_stock', '11.000')
            ->assertJsonPath('item.movements_count', 5);
    }

    public function test_movement_is_rejected_for_inactive_items(): void
    {
        $context = $this->createContext('Inactive');
        $item = $this->createItem($context, 'INACTIVE');

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/inventory/items/'.$item->id.'/status',
                ['is_active' => false]
            )
            ->assertOk()
            ->assertJsonPath('item.is_active', false);

        $this->actingAs($context['user'])
            ->postJson(
                '/api/inventory/items/'.$item->id.'/movements',
                [
                    'type' => 'purchase',
                    'quantity' => 5,
                ]
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['inventory_item_id']);

        $this->assertDatabaseHas('inventory_items', [
            'id' => $item->id,
            'current_stock' => '10.000',
            'is_active' => false,
        ]);

        $this->assertDatabaseCount('stock_movements', 0);
    }

    public function test_inventory_items_and_movements_are_isolated_between_tenants(): void
    {
        $context = $this->createContext('TenantAlpha');
        $otherContext = $this->createContext('TenantBeta');

        $foreignCategory = $this->createCategory(
            $otherContext,
            'Foreign'
        );

        $foreignItem = $this->createItem(
            $otherContext,
            'FOREIGN',
            [
                'category_id' => $foreignCategory->id,
            ]
        );

        $this->actingAs($context['user'])
            ->getJson('/api/inventory/items')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->actingAs($context['user'])
            ->getJson(
                '/api/inventory/items/'.$foreignItem->id
            )
            ->assertNotFound();

        $this->actingAs($context['user'])
            ->postJson(
                '/api/inventory/items/'.$foreignItem->id.'/movements',
                [
                    'type' => 'purchase',
                    'quantity' => 5,
                ]
            )
            ->assertNotFound();

        $this->actingAs($context['user'])
            ->getJson('/api/inventory/categories')
            ->assertOk()
            ->assertJsonCount(0, 'categories');
    }

    public function test_inventory_permissions_are_enforced(): void
    {
        $context = $this->createContext(
            'ViewOnly',
            ['inventory.view']
        );

        $item = $this->createItem($context, 'PERMISSION');

        $this->actingAs($context['user'])
            ->getJson('/api/inventory/summary')
            ->assertOk();

        $this->actingAs($context['user'])
            ->getJson('/api/inventory/categories')
            ->assertOk();

        $this->actingAs($context['user'])
            ->getJson('/api/inventory/items')
            ->assertOk();

        $this->actingAs($context['user'])
            ->getJson('/api/inventory/movements')
            ->assertForbidden();

        $this->actingAs($context['user'])
            ->postJson('/api/inventory/categories', [
                'name' => 'Categoria non autorizzata',
            ])
            ->assertForbidden();

        $this->actingAs($context['user'])
            ->postJson('/api/inventory/items', [
                'code' => 'NOT-AUTHORIZED',
                'name' => 'Prodotto non autorizzato',
                'unit' => 'unit',
                'minimum_stock' => 0,
                'unit_cost' => 0,
            ])
            ->assertForbidden();

        $this->actingAs($context['user'])
            ->postJson(
                '/api/inventory/items/'.$item->id.'/movements',
                [
                    'type' => 'purchase',
                    'quantity' => 1,
                ]
            )
            ->assertForbidden();

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/inventory/items/'.$item->id.'/status',
                ['is_active' => false]
            )
            ->assertForbidden();
    }
}
