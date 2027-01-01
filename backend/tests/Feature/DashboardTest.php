<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\Dentist;
use App\Models\Invoice;
use App\Models\Patient;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Create an active tenant with a verified owner.
     *
     * @return array{tenant: Tenant, user: User, membership: TenantUser}
     */
    private function createTenantWithOwner(string $suffix): array
    {
        $tenant = Tenant::create([
            'name' => 'Studio ' . $suffix,
            'slug' => 'studio-' . strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::firstOrCreate(
            ['slug' => 'owner'],
            [
                'name' => 'Owner',
                'scope' => 'tenant',
                'description' => 'Studio owner',
            ]
        );

        $user = User::create([
            'name' => 'Owner ' . $suffix,
            'email' => strtolower($suffix) . '@example.com',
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

        return [
            'tenant' => $tenant,
            'user' => $user,
            'membership' => $membership,
        ];
    }

    /**
     * The dashboard returns data belonging to the authenticated tenant.
     */
    public function test_dashboard_returns_data_for_the_authenticated_tenant(): void
    {
        $context = $this->createTenantWithOwner('Alpha');

        $tenant = $context['tenant'];
        $user = $context['user'];
        $membership = $context['membership'];

        $now = CarbonImmutable::now('UTC');

        $patient = Patient::create([
            'tenant_id' => $tenant->id,
            'patient_number' => 'PAT-001',
            'first_name' => 'Mario',
            'last_name' => 'Rossi',
            'email' => 'patient@example.com',
            'is_active' => true,
        ]);

        $dentist = Dentist::create([
            'tenant_id' => $tenant->id,
            'tenant_user_id' => $membership->id,
            'specialization' => 'Odontoiatria generale',
            'calendar_color' => '#6366F1',
            'is_active' => true,
        ]);

        Appointment::create([
            'tenant_id' => $tenant->id,
            'patient_id' => $patient->id,
            'dentist_id' => $dentist->id,
            'room_id' => null,
            'start_at' => $now->addHour(),
            'end_at' => $now->addHours(2),
            'status' => 'confirmed',
            'title' => 'Controllo periodico',
        ]);

        Invoice::create([
            'tenant_id' => $tenant->id,
            'patient_id' => $patient->id,
            'invoice_number' => 'INV-001',
            'status' => 'issued',
            'issue_date' => $now
                ->setTimezone('Europe/Madrid')
                ->toDateString(),
            'currency' => 'EUR',
            'subtotal' => 100,
            'discount_total' => 0,
            'tax_total' => 0,
            'total' => 100,
            'amount_paid' => 0,
        ]);

        $response = $this->actingAs($user)
            ->getJson('/api/dashboard?period=30d');


        $response->assertOk();

        $response->assertJsonPath('tenant.id', $tenant->id);
        $response->assertJsonPath('appointments_today.total', 1);
        $response->assertJsonPath('appointments_today.waiting', 1);
        $response->assertJsonPath('patients.total', 1);
        $response->assertJsonPath('finances.revenue', 100);
        $response->assertJsonPath('filters.period', '30d');

        $this->assertCount(
            1,
            $response->json('upcoming_appointments')
        );

        $this->assertCount(
            1,
            $response->json('dentists')
        );
    }

    /**
     * Data from another tenant must never appear in the dashboard.
     */
    public function test_dashboard_does_not_expose_another_tenants_patients(): void
    {
        $context = $this->createTenantWithOwner('Alpha');

        $otherTenant = Tenant::create([
            'name' => 'Studio Beta',
            'slug' => 'studio-beta',
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        Patient::create([
            'tenant_id' => $otherTenant->id,
            'patient_number' => 'PAT-BETA-001',
            'first_name' => 'Other',
            'last_name' => 'Patient',
            'is_active' => true,
        ]);

        $response = $this->actingAs($context['user'])
            ->getJson('/api/dashboard');

        $response->assertOk();

        $response->assertJsonPath('patients.total', 0);
    }

    /**
     * A user without an active tenant cannot access the dashboard.
     */
    public function test_dashboard_requires_an_active_tenant_membership(): void
    {
        $user = User::create([
            'name' => 'Unassigned User',
            'email' => 'unassigned@example.com',
            'password' => 'ClinicFlow-Test-2026!',
        ]);

        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();

        $response = $this->actingAs($user)
            ->getJson('/api/dashboard');

        $response->assertForbidden();
    }

    /**
     * A dentist belonging to another tenant cannot be selected.
     */
    public function test_dashboard_rejects_a_dentist_from_another_tenant(): void
    {
        $context = $this->createTenantWithOwner('Alpha');

        $otherContext = $this->createTenantWithOwner('Beta');

        $otherDentist = Dentist::create([
            'tenant_id' => $otherContext['tenant']->id,
            'tenant_user_id' => $otherContext['membership']->id,
            'specialization' => 'Ortodontia',
            'calendar_color' => '#6366F1',
            'is_active' => true,
        ]);

        $response = $this->actingAs($context['user'])
            ->getJson('/api/dashboard?dentist_id=' . $otherDentist->id);

        $response->assertUnprocessable();

        $response->assertJsonValidationErrors([
            'dentist_id',
        ]);
    }

    /**
     * The dashboard accepts only supported periods.
     */
    public function test_dashboard_validates_the_selected_period(): void
    {
        $context = $this->createTenantWithOwner('Alpha');

        $response = $this->actingAs($context['user'])
            ->getJson('/api/dashboard?period=invalid');

        $response->assertUnprocessable();

        $response->assertJsonValidationErrors([
            'period',
        ]);
    }
}
