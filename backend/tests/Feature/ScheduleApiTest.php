<?php

namespace Tests\Feature;

use App\Models\Dentist;
use App\Models\DentistAvailability;
use App\Models\DentistTimeOff;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Room;
use App\Models\RoomBlock;
use App\Models\StudioBusinessHour;
use App\Models\StudioClosure;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ScheduleApiTest extends TestCase
{
    use RefreshDatabase;

    private function createTenantContext(
        string $suffix,
        bool $grantPermissions = true
    ): array {
        $tenant = Tenant::create([
            'name' => 'Schedule Studio ' . $suffix,
            'slug' => 'schedule-studio-' . strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => 'Owner ' . $suffix,
            'slug' => 'schedule-owner-' . strtolower($suffix),
            'scope' => 'tenant',
            'description' => 'Schedule API test role.',
        ]);

        $user = User::create([
            'name' => 'Owner ' . $suffix,
            'email' => strtolower($suffix) . '@schedule-test.example',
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

        if ($grantPermissions) {
            $permission = Permission::firstOrCreate(
                ['slug' => 'availability.view'],
                [
                    'name' => 'Visualizza disponibilità',
                    'scope' => 'tenant',
                    'description' => 'Schedule API test permission.',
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
            'user' => $user,
            'role' => $role,
            'membership' => $membership,
        ];
    }

    private function createScheduleResources(
        array $context,
        string $suffix
    ): array {
        $tenant = $context['tenant'];
        $membership = $context['membership'];

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDay()
            ->setTime(10, 0, 0);

        $end = $start->addHour();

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

        return [
            'dentist' => $dentist,
            'room' => $room,
            'start' => $start,
            'end' => $end,
        ];
    }

    private function scheduleUrl(
        CarbonImmutable $from,
        CarbonImmutable $to
    ): string {
        return '/api/schedule?from='
            . $from->toDateString()
            . '&to='
            . $to->toDateString();
    }

    public function test_user_can_view_the_schedule_of_the_active_tenant(): void
    {
        $context = $this->createTenantContext('View');

        $resources = $this->createScheduleResources(
            $context,
            'VIEW'
        );

        $response = $this->actingAs($context['user'])
            ->getJson(
                $this->scheduleUrl(
                    $resources['start'],
                    $resources['start']
                )
            );

        $response->assertOk()
            ->assertJsonPath('tenant.id', $context['tenant']->id)
            ->assertJsonPath('tenant.timezone', 'Europe/Madrid')
            ->assertJsonPath(
                'filters.from',
                $resources['start']->toDateString()
            )
            ->assertJsonPath(
                'filters.to',
                $resources['start']->toDateString()
            )
            ->assertJsonStructure([
                'tenant' => [
                    'id',
                    'name',
                    'timezone',
                    'currency',
                ],
                'filters' => [
                    'from',
                    'to',
                    'dentist_id',
                ],
                'business_hours',
                'closures',
                'dentists',
                'availabilities',
                'time_off',
                'rooms',
                'room_blocks',
            ]);

        $this->assertSame(
            $resources['dentist']->id,
            $response->json('dentists.0.id')
        );

        $this->assertSame(
            $resources['room']->id,
            $response->json('rooms.0.id')
        );
    }

    public function test_user_without_availability_view_permission_cannot_view_schedule(): void
    {
        $context = $this->createTenantContext(
            'NoPermission',
            grantPermissions: false
        );

        $resources = $this->createScheduleResources(
            $context,
            'NOPERMISSION'
        );

        $response = $this->actingAs($context['user'])
            ->getJson(
                $this->scheduleUrl(
                    $resources['start'],
                    $resources['start']
                )
            );

        $response->assertForbidden();
    }

    public function test_schedule_rejects_an_interval_longer_than_62_days(): void
    {
        $context = $this->createTenantContext('LongRange');

        $resources = $this->createScheduleResources(
            $context,
            'LONGRANGE'
        );

        $from = $resources['start'];
        $to = $from->addDays(62);

        $response = $this->actingAs($context['user'])
            ->getJson($this->scheduleUrl($from, $to));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['to']);
    }

    public function test_schedule_rejects_a_date_range_where_to_precedes_from(): void
    {
        $context = $this->createTenantContext('InvalidRange');

        $resources = $this->createScheduleResources(
            $context,
            'INVALIDRANGE'
        );

        $from = $resources['start'];
        $to = $from->subDay();

        $response = $this->actingAs($context['user'])
            ->getJson($this->scheduleUrl($from, $to));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['to']);
    }

    public function test_schedule_returns_only_active_schedule_resources(): void
    {
        $context = $this->createTenantContext('ActiveResources');

        $resources = $this->createScheduleResources(
            $context,
            'ACTIVERESOURCES'
        );

        $tenantId = $context['tenant']->id;
        $dentistId = $resources['dentist']->id;
        $roomId = $resources['room']->id;
        $userId = $context['user']->id;
        $start = $resources['start'];
        $end = $resources['end'];

        $activeBusinessHour = StudioBusinessHour::create([
            'tenant_id' => $tenantId,
            'day_of_week' => $start->dayOfWeek,
            'start_time' => '09:00:00',
            'end_time' => '18:00:00',
            'effective_from' => $start->toDateString(),
            'effective_until' => null,
            'is_active' => true,
        ]);

        StudioBusinessHour::create([
            'tenant_id' => $tenantId,
            'day_of_week' => $start->dayOfWeek,
            'start_time' => '08:00:00',
            'end_time' => '09:00:00',
            'effective_from' => $start->toDateString(),
            'effective_until' => null,
            'is_active' => false,
        ]);

        $activeClosure = StudioClosure::create([
            'tenant_id' => $tenantId,
            'title' => 'Chiusura di test',
            'type' => 'special_closure',
            'start_at' => $start->setTime(12, 0)->utc()->toDateTimeString(),
            'end_at' => $start->setTime(13, 0)->utc()->toDateTimeString(),
            'reason' => 'Test',
            'is_active' => true,
            'created_by' => $userId,
        ]);

        StudioClosure::create([
            'tenant_id' => $tenantId,
            'title' => 'Chiusura disattivata',
            'type' => 'other',
            'start_at' => $start->setTime(14, 0)->utc()->toDateTimeString(),
            'end_at' => $start->setTime(15, 0)->utc()->toDateTimeString(),
            'reason' => 'Test',
            'is_active' => false,
            'created_by' => $userId,
        ]);

        $activeAvailability = DentistAvailability::create([
            'tenant_id' => $tenantId,
            'dentist_id' => $dentistId,
            'day_of_week' => $start->dayOfWeek,
            'start_time' => '09:00:00',
            'end_time' => '18:00:00',
            'effective_from' => $start->toDateString(),
            'effective_until' => null,
            'is_active' => true,
        ]);

        DentistAvailability::create([
            'tenant_id' => $tenantId,
            'dentist_id' => $dentistId,
            'day_of_week' => $start->dayOfWeek,
            'start_time' => '08:00:00',
            'end_time' => '09:00:00',
            'effective_from' => $start->toDateString(),
            'effective_until' => null,
            'is_active' => false,
        ]);

        $activeTimeOff = DentistTimeOff::create([
            'tenant_id' => $tenantId,
            'dentist_id' => $dentistId,
            'start_at' => $start->utc()->toDateTimeString(),
            'end_at' => $end->utc()->toDateTimeString(),
            'type' => 'vacation',
            'reason' => 'Assenza approvata',
            'status' => 'approved',
            'created_by' => $userId,
        ]);

        DentistTimeOff::create([
            'tenant_id' => $tenantId,
            'dentist_id' => $dentistId,
            'start_at' => $start->utc()->toDateTimeString(),
            'end_at' => $end->utc()->toDateTimeString(),
            'type' => 'other',
            'reason' => 'Assenza rifiutata',
            'status' => 'rejected',
            'created_by' => $userId,
        ]);

        $activeRoomBlock = RoomBlock::create([
            'tenant_id' => $tenantId,
            'room_id' => $roomId,
            'start_at' => $start->utc()->toDateTimeString(),
            'end_at' => $end->utc()->toDateTimeString(),
            'type' => 'maintenance',
            'reason' => 'Manutenzione di test',
            'status' => 'active',
            'created_by' => $userId,
        ]);

        RoomBlock::create([
            'tenant_id' => $tenantId,
            'room_id' => $roomId,
            'start_at' => $start->utc()->toDateTimeString(),
            'end_at' => $end->utc()->toDateTimeString(),
            'type' => 'other',
            'reason' => 'Blocco cancellato',
            'status' => 'cancelled',
            'created_by' => $userId,
        ]);

        $response = $this->actingAs($context['user'])
            ->getJson(
                $this->scheduleUrl($start, $start)
            );

        $response->assertOk();

        $this->assertSame(
            [$activeBusinessHour->id],
            collect($response->json('business_hours'))
                ->pluck('id')
                ->all()
        );

        $this->assertSame(
            [$activeClosure->id],
            collect($response->json('closures'))
                ->pluck('id')
                ->all()
        );

        $this->assertSame(
            [$activeAvailability->id],
            collect($response->json('availabilities'))
                ->pluck('id')
                ->all()
        );

        $this->assertSame(
            [$activeTimeOff->id],
            collect($response->json('time_off'))
                ->pluck('id')
                ->all()
        );

        $this->assertSame(
            [$activeRoomBlock->id],
            collect($response->json('room_blocks'))
                ->pluck('id')
                ->all()
        );
    }

    public function test_schedule_does_not_expose_resources_from_another_tenant(): void
    {
        $firstContext = $this->createTenantContext('TenantFirst');
        $secondContext = $this->createTenantContext('TenantSecond');

        $firstResources = $this->createScheduleResources(
            $firstContext,
            'TENANTFIRST'
        );

        $secondResources = $this->createScheduleResources(
            $secondContext,
            'TENANTSECOND'
        );

        $response = $this->actingAs($firstContext['user'])
            ->getJson(
                $this->scheduleUrl(
                    $firstResources['start'],
                    $firstResources['start']
                )
            );

        $response->assertOk()
            ->assertJsonPath(
                'tenant.id',
                $firstContext['tenant']->id
            );

        $returnedDentistIds = collect(
            $response->json('dentists')
        )->pluck('id')->all();

        $returnedRoomIds = collect(
            $response->json('rooms')
        )->pluck('id')->all();

        $this->assertContains(
            $firstResources['dentist']->id,
            $returnedDentistIds
        );

        $this->assertNotContains(
            $secondResources['dentist']->id,
            $returnedDentistIds
        );

        $this->assertContains(
            $firstResources['room']->id,
            $returnedRoomIds
        );

        $this->assertNotContains(
            $secondResources['room']->id,
            $returnedRoomIds
        );
    }
}
