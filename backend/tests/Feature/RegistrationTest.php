<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Auth\Events\Registered;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class RegistrationTest extends TestCase
{
    use RefreshDatabase;

    private Role $ownerRole;

    private Role $superAdminRole;

    protected function setUp(): void
    {
        parent::setUp();

        // Create the roles required by the registration tests.
        $this->ownerRole = Role::create([
            'name' => 'Owner',
            'slug' => 'owner',
            'scope' => 'tenant',
            'description' => 'Studio owner',
        ]);

        $this->superAdminRole = Role::create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'scope' => 'platform',
            'description' => 'Platform administrator',
        ]);
    }

    /**
     * Return a valid registration payload.
     */
    private function registrationPayload(array $overrides = []): array
    {
        return array_replace([
            'clinicName' => 'Studio Dentistico Rossi',
            'ownerName' => 'Mario Rossi',
            'email' => 'mario@example.com',
            'password' => 'ClinicFlow-Test-2026!',
            'password_confirmation' => 'ClinicFlow-Test-2026!',
            'termsAccepted' => true,
        ], $overrides);
    }

    /**
     * A successful registration creates the tenant, owner and consents.
     */
    public function test_registration_creates_tenant_owner_and_two_consents(): void
    {
        Event::fake([Registered::class]);

        $response = $this->postJson('/register', array_merge(
            $this->registrationPayload(),
            [
                // Attempted privilege escalation.
                'role_id' => $this->superAdminRole->id,
                'role' => 'super-admin',
                'scope' => 'platform',
            ]
        ));

        $response->assertSuccessful();

        $tenant = Tenant::query()
            ->where('name', 'Studio Dentistico Rossi')
            ->firstOrFail();

        $user = User::query()
            ->where('email', 'mario@example.com')
            ->firstOrFail();

        // Verify tenant creation.
        $this->assertDatabaseCount('tenants', 1);

        $this->assertSame(
            'studio-dentistico-rossi',
            $tenant->slug
        );

        // Verify owner creation.
        $this->assertDatabaseCount('users', 1);

        $this->assertSame('Mario Rossi', $user->name);

        $this->assertTrue(
            Hash::check('ClinicFlow-Test-2026!', $user->password)
        );

        // Email must initially be unverified.
        $this->assertNull($user->email_verified_at);

        // Verify tenant membership and assigned role.
        $this->assertDatabaseHas('tenant_users', [
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'role_id' => $this->ownerRole->id,
            'status' => 'active',
        ]);

        // The user must not receive the platform role.
        $this->assertDatabaseMissing('tenant_users', [
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'role_id' => $this->superAdminRole->id,
        ]);

        // Verify both legal consents.
        $this->assertDatabaseCount('consents', 2);

        $this->assertDatabaseHas('consents', [
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'consent_type' => 'terms_of_service',
            'document_version' => '1.0',
            'accepted' => 1,
        ]);

        $this->assertDatabaseHas('consents', [
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'consent_type' => 'privacy_policy',
            'document_version' => '1.0',
            'accepted' => 1,
        ]);

        // Verify the email verification event.
        Event::assertDispatched(
            Registered::class,
            fn (Registered $event) => $event->user->is($user)
        );
    }

    /**
     * Registration must fail when terms are not accepted.
     */
    public function test_registration_requires_terms_acceptance(): void
    {
        $response = $this->postJson(
            '/register',
            $this->registrationPayload([
                'termsAccepted' => false,
            ])
        );

        $response->assertUnprocessable();

        $response->assertJsonValidationErrors([
            'termsAccepted',
        ]);

        $this->assertDatabaseCount('tenants', 0);
        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('tenant_users', 0);
        $this->assertDatabaseCount('consents', 0);
    }

    /**
     * An already registered email cannot create another tenant.
     */
    public function test_registration_rejects_duplicate_email(): void
    {
        User::create([
            'name' => 'Existing User',
            'email' => 'mario@example.com',
            'password' => 'Existing-Password-2026!',
        ]);

        $response = $this->postJson(
            '/register',
            $this->registrationPayload()
        );

        $response->assertUnprocessable();

        $response->assertJsonValidationErrors([
            'email',
        ]);

        $this->assertDatabaseCount('tenants', 0);
        $this->assertDatabaseCount('users', 1);
        $this->assertDatabaseCount('tenant_users', 0);
        $this->assertDatabaseCount('consents', 0);
    }

    /**
     * Tenant slugs must remain unique.
     */
    public function test_registration_generates_unique_tenant_slug(): void
    {
        Tenant::create([
            'name' => 'Existing Studio',
            'slug' => 'studio-dentistico-rossi',
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $response = $this->postJson(
            '/register',
            $this->registrationPayload()
        );

        $response->assertSuccessful();

        $this->assertDatabaseHas('tenants', [
            'name' => 'Studio Dentistico Rossi',
            'slug' => 'studio-dentistico-rossi-2',
        ]);
    }
}
