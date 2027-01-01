<?php

namespace Tests\Feature;

use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class TenantPermissionMiddlewareTest extends TestCase
{
    use RefreshDatabase;

    private const TEST_ENDPOINT = '/api/__tests/tenant-permission';

    protected function setUp(): void
    {
        parent::setUp();

        // This route exists only during these tests.
        Route::middleware([
            'auth:sanctum',
            'verified',
            'tenant.permission:calendar.view',
        ])->get(self::TEST_ENDPOINT, function () {
            return response()->json([
                'authorized' => true,
            ]);
        });
    }

    private function createVerifiedUser(string $suffix): User
    {
        $user = User::create([
            'name' => 'Test User ' . $suffix,
            'email' => strtolower($suffix) . '@example.com',
            'password' => 'ClinicFlow-Test-2026!',
        ]);

        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();

        return $user;
    }

    /**
     * Create an active tenant membership for a user.
     *
     * @return array{tenant: Tenant, role: Role, membership: TenantUser}
     */
    private function createMembership(
        User $user,
        string $suffix,
        string $membershipStatus = 'active',
        string $tenantStatus = 'active',
        string $roleScope = 'tenant'
    ): array {
        $tenant = Tenant::create([
            'name' => 'Test Studio ' . $suffix,
            'slug' => 'test-studio-' . strtolower($suffix),
            'status' => $tenantStatus,
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => 'Test Role ' . $suffix,
            'slug' => 'test-role-' . strtolower($suffix),
            'scope' => $roleScope,
            'description' => 'Test role for permission middleware.',
        ]);

        $membership = TenantUser::create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'role_id' => $role->id,
            'status' => $membershipStatus,
            'joined_at' => now(),
        ]);

        return [
            'tenant' => $tenant,
            'role' => $role,
            'membership' => $membership,
        ];
    }

    private function grantPermission(
        Role $role,
        string $scope = 'tenant'
    ): Permission {
        $permission = Permission::create([
            'name' => 'Visualizzare calendario',
            'slug' => 'calendar.view',
            'scope' => $scope,
            'description' => 'Test calendar permission.',
        ]);

        DB::table('role_permissions')->insert([
            'role_id' => $role->id,
            'permission_id' => $permission->id,
            'created_at' => now(),
        ]);

        return $permission;
    }

    public function test_user_with_tenant_permission_can_access_endpoint(): void
    {
        $user = $this->createVerifiedUser('allowed');

        $context = $this->createMembership($user, 'allowed');

        $this->grantPermission($context['role']);

        $response = $this->actingAs($user)
            ->getJson(self::TEST_ENDPOINT);

        $response->assertOk()
            ->assertJsonPath('authorized', true);
    }

    public function test_user_without_permission_is_forbidden(): void
    {
        $user = $this->createVerifiedUser('denied');

        $this->createMembership($user, 'denied');

        $response = $this->actingAs($user)
            ->getJson(self::TEST_ENDPOINT);

        $response->assertForbidden();
    }

    public function test_platform_permission_does_not_grant_tenant_access(): void
    {
        $user = $this->createVerifiedUser('platform');

        $context = $this->createMembership($user, 'platform');

        $this->grantPermission($context['role'], 'platform');

        $response = $this->actingAs($user)
            ->getJson(self::TEST_ENDPOINT);

        $response->assertForbidden();
    }

    public function test_inactive_membership_cannot_access_endpoint(): void
    {
        $user = $this->createVerifiedUser('suspended');

        $this->createMembership(
            $user,
            'suspended',
            membershipStatus: 'suspended'
        );

        $response = $this->actingAs($user)
            ->getJson(self::TEST_ENDPOINT);

        $response->assertForbidden();
    }

    public function test_user_without_tenant_membership_is_forbidden(): void
    {
        $user = $this->createVerifiedUser('unassigned');

        $response = $this->actingAs($user)
            ->getJson(self::TEST_ENDPOINT);

        $response->assertForbidden();
    }

    public function test_user_with_multiple_active_tenants_receives_conflict(): void
    {
        $user = $this->createVerifiedUser('multiple');

        $this->createMembership($user, 'multiple-one');
        $this->createMembership($user, 'multiple-two');

        $response = $this->actingAs($user)
            ->getJson(self::TEST_ENDPOINT);

        $response->assertStatus(409);
    }

    public function test_inactive_tenant_cannot_be_used(): void
    {
        $user = $this->createVerifiedUser('inactive');

        $this->createMembership(
            $user,
            'inactive',
            tenantStatus: 'suspended'
        );

        $response = $this->actingAs($user)
            ->getJson(self::TEST_ENDPOINT);

        $response->assertForbidden();
    }
}
