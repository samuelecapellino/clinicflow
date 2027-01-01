<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\Dentist;
use App\Models\DentistAvailability;
use App\Models\Permission;
use App\Models\Patient;
use App\Models\Role;
use App\Models\Room;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\Treatment;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CalendarApiTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Create a verified user with an active tenant membership.
     *
     * @return array{
     *     tenant: Tenant,
     *     user: User,
     *     membership: TenantUser,
     *     role: Role
     * }
     */
    private function createTenantContext(
        string $suffix,
        bool $grantCalendarPermission = true
    ): array {
        $tenant = Tenant::create([
            'name' => 'Calendar Studio ' . $suffix,
            'slug' => 'calendar-studio-' . strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => 'Calendar Owner ' . $suffix,
            'slug' => 'calendar-owner-' . strtolower($suffix),
            'scope' => 'tenant',
            'description' => 'Calendar API test role.',
        ]);

        $user = User::create([
            'name' => 'Owner ' . $suffix,
            'email' => strtolower($suffix) . '@calendar-test.example',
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

        if ($grantCalendarPermission) {
            $permission = Permission::firstOrCreate(
                ['slug' => 'calendar.view'],
                [
                    'name' => 'Visualizzare calendario',
                    'scope' => 'tenant',
                    'description' => 'Access calendar data.',
                ]
            );

            DB::table('role_permissions')->insert([
                'role_id' => $role->id,
                'permission_id' => $permission->id,
                'created_at' => now(),
            ]);
        }

        return [
            'tenant' => $tenant,
            'user' => $user,
            'membership' => $membership,
            'role' => $role,
        ];
    }

    /**
     * Create an appointment and its related calendar resources.
     *
     * @return array{
     *     patient: Patient,
     *     dentist: Dentist,
     *     room: Room,
     *     treatment: Treatment,
     *     appointment: Appointment,
     *     date: string
     * }
     */
    private function createCalendarRecords(
        array $context,
        string $suffix
    ): array {
        $tenant = $context['tenant'];
        $membership = $context['membership'];

        $startLocal = CarbonImmutable::now('Europe/Madrid')
            ->addDay()
            ->setTime(10, 0);

        $endLocal = $startLocal->addHour();

        $patient = Patient::create([
            'tenant_id' => $tenant->id,
            'patient_number' => 'PAT-' . strtoupper($suffix),
            'first_name' => 'Patient',
            'last_name' => $suffix,
            'email' => strtolower($suffix) . '@patient.example',
            'is_active' => true,
        ]);

        $dentist = Dentist::create([
            'tenant_id' => $tenant->id,
            'tenant_user_id' => $membership->id,
            'specialization' => 'Odontoiatria generale',
            'calendar_color' => '#8B5CF6',
            'is_active' => true,
        ]);

        $room = Room::create([
            'tenant_id' => $tenant->id,
            'name' => 'Sala ' . $suffix,
            'code' => 'ROOM-' . strtoupper($suffix),
            'type' => 'Dental chair',
            'capacity' => 1,
            'is_active' => true,
        ]);

        $treatment = Treatment::create([
            'tenant_id' => $tenant->id,
            'code' => 'TRT-' . strtoupper($suffix),
            'name' => 'Controllo ' . $suffix,
            'description' => 'Trattamento dimostrativo.',
            'duration_minutes' => 60,
            'price' => 80,
            'is_active' => true,
        ]);

        $appointment = Appointment::create([
            'tenant_id' => $tenant->id,
            'patient_id' => $patient->id,
            'dentist_id' => $dentist->id,
            'room_id' => $room->id,
            'start_at' => $startLocal->utc()->toDateTimeString(),
            'end_at' => $endLocal->utc()->toDateTimeString(),
            'status' => 'confirmed',
            'title' => 'Visita ' . $suffix,
            'created_by' => $context['user']->id,
        ]);

        DB::table('appointment_treatments')->insert([
            'tenant_id' => $tenant->id,
            'appointment_id' => $appointment->id,
            'treatment_id' => $treatment->id,
            'price' => 80,
            'duration_minutes' => 60,
            'quantity' => 1,
            'notes' => null,
            'created_at' => now(),
        ]);

        DentistAvailability::create([
            'tenant_id' => $tenant->id,
            'dentist_id' => $dentist->id,
            'day_of_week' => $startLocal->dayOfWeek,
            'start_time' => '09:00:00',
            'end_time' => '18:00:00',
            'effective_from' => $startLocal->toDateString(),
            'effective_until' => null,
            'is_active' => true,
        ]);

        return [
            'patient' => $patient,
            'dentist' => $dentist,
            'room' => $room,
            'treatment' => $treatment,
            'appointment' => $appointment,
            'date' => $startLocal->toDateString(),
        ];
    }

    public function test_calendar_returns_appointments_and_resources_for_the_active_tenant(): void
    {
        $alpha = $this->createTenantContext('Alpha');
        $beta = $this->createTenantContext('Beta');

        $alphaRecords = $this->createCalendarRecords($alpha, 'ALPHA');
        $this->createCalendarRecords($beta, 'BETA');

        $response = $this->actingAs($alpha['user'])
            ->getJson(
                '/api/calendar?from=' . $alphaRecords['date']
                . '&to=' . $alphaRecords['date']
            );

        $response->assertOk();

        $response->assertJsonPath('tenant.id', $alpha['tenant']->id);
        $response->assertJsonPath('filters.from', $alphaRecords['date']);

        $response->assertJsonCount(1, 'appointments');
        $response->assertJsonCount(1, 'dentists');
        $response->assertJsonCount(1, 'rooms');
        $response->assertJsonCount(1, 'treatments');
        $response->assertJsonCount(1, 'availabilities');

        $response->assertJsonPath(
            'appointments.0.patient.name',
            'Patient ALPHA'
        );

        $response->assertJsonPath(
            'appointments.0.dentist.name',
            'Owner Alpha'
        );

        $response->assertJsonPath(
            'appointments.0.room.name',
            'Sala ALPHA'
        );

        $response->assertJsonPath(
            'appointments.0.treatments.0.name',
            'Controllo ALPHA'
        );
    }

    public function test_calendar_can_filter_appointments_by_status(): void
    {
        $context = $this->createTenantContext('Status');

        $records = $this->createCalendarRecords($context, 'STATUS');

        $response = $this->actingAs($context['user'])
            ->getJson(
                '/api/calendar?from=' . $records['date']
                . '&to=' . $records['date']
                . '&status=cancelled'
            );

        $response->assertOk();
        $response->assertJsonCount(0, 'appointments');
    }

    public function test_calendar_rejects_a_dentist_from_another_tenant(): void
    {
        $alpha = $this->createTenantContext('FilterAlpha');
        $beta = $this->createTenantContext('FilterBeta');

        $alphaRecords = $this->createCalendarRecords($alpha, 'FILTERA');
        $betaRecords = $this->createCalendarRecords($beta, 'FILTERB');

        $response = $this->actingAs($alpha['user'])
            ->getJson(
                '/api/calendar?from=' . $alphaRecords['date']
                . '&to=' . $alphaRecords['date']
                . '&dentist_id=' . $betaRecords['dentist']->id
            );

        $response->assertUnprocessable();
        $response->assertJsonValidationErrors(['dentist_id']);
    }

    public function test_calendar_requires_the_calendar_view_permission(): void
    {
        $context = $this->createTenantContext(
            'NoPermission',
            grantCalendarPermission: false
        );

        $response = $this->actingAs($context['user'])
            ->getJson('/api/calendar?from=2026-12-20&to=2026-12-20');

        $response->assertForbidden();
    }

    public function test_calendar_requires_valid_date_filters(): void
    {
        $context = $this->createTenantContext('InvalidDates');

        $response = $this->actingAs($context['user'])
            ->getJson('/api/calendar?from=invalid&to=invalid');

        $response->assertUnprocessable();
        $response->assertJsonValidationErrors([
            'from',
            'to',
        ]);
    }

    public function test_calendar_rejects_ranges_longer_than_62_days(): void
    {
        $context = $this->createTenantContext('LongRange');

        $from = CarbonImmutable::now('Europe/Madrid')
            ->toDateString();

        $to = CarbonImmutable::now('Europe/Madrid')
            ->addDays(62)
            ->toDateString();

        $response = $this->actingAs($context['user'])
            ->getJson('/api/calendar?from=' . $from . '&to=' . $to);

        $response->assertUnprocessable();
        $response->assertJsonValidationErrors(['to']);
    }
}
