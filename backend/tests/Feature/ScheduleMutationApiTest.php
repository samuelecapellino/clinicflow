<?php

namespace Tests\Feature;

use App\Models\Dentist;
use App\Models\DentistAvailability;
use App\Models\Patient;
use App\Models\Permission;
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

class ScheduleMutationApiTest extends TestCase
{
    use RefreshDatabase;

    private function createContext(
        string $suffix,
        array $permissions = [
            'studio.hours.manage',
            'studio.closures.manage',
            'availability.manage',
            'availability.request',
            'availability.review',
            'rooms.block',
            'appointments.create',
        ]
    ): array {
        $tenant = Tenant::create([
            'name' => 'Schedule Mutation ' . $suffix,
            'slug' => 'schedule-mutation-' . strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::firstOrCreate(
            ['slug' => 'owner'],
            [
                'name' => 'Owner',
                'scope' => 'tenant',
                'description' => 'ClinicFlow studio owner.',
            ]
        );

        $user = User::create([
            'name' => 'Owner ' . $suffix,
            'email' => strtolower($suffix) . '@schedule-mutation.example',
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
                    'description' => 'Schedule mutation test permission.',
                ]
            );

            DB::table('role_permissions')->insertOrIgnore([
                'role_id' => $role->id,
                'permission_id' => $permission->id,
                'created_at' => now(),
            ]);
        }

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

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDays(5)
            ->setTime(10, 0, 0);

        return [
            'tenant' => $tenant,
            'user' => $user,
            'membership' => $membership,
            'dentist' => $dentist,
            'room' => $room,
            'start' => $start,
        ];
    }

    /**
     * Crea un appuntamento operativo tramite la vera API, così i test
     * verificano i vincoli usando lo stesso flusso dell'applicazione.
     */
    private function createOperationalAppointment(array $context, string $suffix): array
    {
        $patient = Patient::create([
            'tenant_id' => $context['tenant']->id,
            'patient_number' => 'PAT-' . strtoupper($suffix),
            'first_name' => 'Paziente',
            'last_name' => $suffix,
            'email' => strtolower($suffix) . '@patient.example',
            'is_active' => true,
        ]);

        $treatment = Treatment::create([
            'tenant_id' => $context['tenant']->id,
            'code' => 'TR-' . strtoupper($suffix),
            'name' => 'Trattamento ' . $suffix,
            'description' => 'Trattamento creato per i test di disponibilità.',
            'duration_minutes' => 60,
            'price' => 80,
            'is_active' => true,
        ]);

        $availability = DentistAvailability::create([
            'tenant_id' => $context['tenant']->id,
            'dentist_id' => $context['dentist']->id,
            'day_of_week' => $context['start']->dayOfWeek,
            'start_time' => '09:00',
            'end_time' => '18:00',
            'effective_from' => $context['start']->toDateString(),
            'effective_until' => null,
            'is_active' => true,
        ]);

        $start = $context['start']->setTime(10, 0, 0);
        $end = $start->addHour();

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', [
                'patient_id' => $patient->id,
                'dentist_id' => $context['dentist']->id,
                'room_id' => $context['room']->id,
                'start_at' => $start->format('Y-m-d H:i:s'),
                'end_at' => $end->format('Y-m-d H:i:s'),
                'title' => 'Appuntamento operativo ' . $suffix,
                'notes' => 'Creato automaticamente dal test.',
                'treatment_id' => $treatment->id,
                'quantity' => 1,
            ]);

        $response->assertCreated();

        $appointmentId = $response->json('appointment.id');

        $this->assertNotEmpty($appointmentId);

        $this->assertDatabaseHas('appointments', [
            'id' => $appointmentId,
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'dentist_id' => $context['dentist']->id,
            'room_id' => $context['room']->id,
            'status' => 'scheduled',
        ]);

        return [
            'id' => $appointmentId,
            'patient' => $patient,
            'treatment' => $treatment,
            'availability' => $availability,
            'start' => $start,
            'end' => $end,
        ];
    }

    public function test_owner_can_create_and_deactivate_business_hours(): void
    {
        $context = $this->createContext('BusinessHours');

        $response = $this->actingAs($context['user'])
            ->postJson('/api/schedule/business-hours', [
                'day_of_week' => $context['start']->dayOfWeek,
                'start_time' => '09:00',
                'end_time' => '18:00',
                'effective_from' => $context['start']->toDateString(),
                'effective_until' => null,
            ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'message',
                'business_hour' => ['id'],
            ]);

        $id = $response->json('business_hour.id');

        $this->assertDatabaseHas('studio_business_hours', [
            'id' => $id,
            'tenant_id' => $context['tenant']->id,
            'is_active' => true,
        ]);

        $deleteResponse = $this->actingAs($context['user'])
            ->deleteJson('/api/schedule/business-hours/' . $id);

        $deleteResponse->assertOk();

        $this->assertDatabaseHas('studio_business_hours', [
            'id' => $id,
            'is_active' => false,
        ]);
    }

    public function test_owner_can_create_and_deactivate_a_closure(): void
    {
        $context = $this->createContext('Closure');

        $start = $context['start']->setTime(12, 0);
        $end = $start->addHour();

        $response = $this->actingAs($context['user'])
            ->postJson('/api/schedule/closures', [
                'title' => 'Chiusura di test',
                'type' => 'special_closure',
                'start_at' => $start->format('Y-m-d H:i'),
                'end_at' => $end->format('Y-m-d H:i'),
                'reason' => 'Test automatico.',
            ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'message',
                'closure' => ['id'],
            ]);

        $id = $response->json('closure.id');

        $this->assertDatabaseHas('studio_closures', [
            'id' => $id,
            'tenant_id' => $context['tenant']->id,
            'is_active' => true,
        ]);

        $deleteResponse = $this->actingAs($context['user'])
            ->deleteJson('/api/schedule/closures/' . $id);

        $deleteResponse->assertOk();

        $this->assertDatabaseHas('studio_closures', [
            'id' => $id,
            'is_active' => false,
        ]);
    }

    public function test_owner_can_create_and_deactivate_dentist_availability(): void
    {
        $context = $this->createContext('Availability');

        $response = $this->actingAs($context['user'])
            ->postJson('/api/schedule/availabilities', [
                'dentist_id' => $context['dentist']->id,
                'day_of_week' => $context['start']->dayOfWeek,
                'start_time' => '09:00',
                'end_time' => '18:00',
                'effective_from' => $context['start']->toDateString(),
                'effective_until' => null,
            ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'message',
                'availability' => ['id'],
            ]);

        $id = $response->json('availability.id');

        $this->assertDatabaseHas('dentist_availabilities', [
            'id' => $id,
            'tenant_id' => $context['tenant']->id,
            'dentist_id' => $context['dentist']->id,
            'is_active' => true,
        ]);

        $deleteResponse = $this->actingAs($context['user'])
            ->deleteJson('/api/schedule/availabilities/' . $id);

        $deleteResponse->assertOk();

        $this->assertDatabaseHas('dentist_availabilities', [
            'id' => $id,
            'is_active' => false,
        ]);
    }

    public function test_owner_can_request_and_approve_dentist_time_off(): void
    {
        $context = $this->createContext('TimeOff');

        $start = $context['start']->setTime(12, 0);
        $end = $start->addHour();

        $response = $this->actingAs($context['user'])
            ->postJson('/api/schedule/time-off', [
                'dentist_id' => $context['dentist']->id,
                'start_at' => $start->format('Y-m-d H:i'),
                'end_at' => $end->format('Y-m-d H:i'),
                'type' => 'vacation',
                'reason' => 'Assenza di test.',
            ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'message',
                'time_off' => ['id', 'status'],
            ])
            ->assertJsonPath('time_off.status', 'pending');

        $id = $response->json('time_off.id');

        $this->assertDatabaseHas('dentist_time_off', [
            'id' => $id,
            'tenant_id' => $context['tenant']->id,
            'dentist_id' => $context['dentist']->id,
            'status' => 'pending',
        ]);

        $reviewResponse = $this->actingAs($context['user'])
            ->patchJson(
                '/api/schedule/time-off/' . $id . '/review',
                ['decision' => 'approved']
            );

        $reviewResponse->assertOk()
            ->assertJsonPath('time_off.status', 'approved');

        $this->assertDatabaseHas('dentist_time_off', [
            'id' => $id,
            'status' => 'approved',
        ]);
    }

    public function test_owner_can_create_and_cancel_a_room_block(): void
    {
        $context = $this->createContext('RoomBlock');

        $start = $context['start']->setTime(12, 0);
        $end = $start->addHour();

        $response = $this->actingAs($context['user'])
            ->postJson('/api/schedule/room-blocks', [
                'room_id' => $context['room']->id,
                'start_at' => $start->format('Y-m-d H:i'),
                'end_at' => $end->format('Y-m-d H:i'),
                'type' => 'maintenance',
                'reason' => 'Manutenzione di test.',
            ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'message',
                'room_block' => ['id', 'status'],
            ])
            ->assertJsonPath('room_block.status', 'active');

        $id = $response->json('room_block.id');

        $this->assertDatabaseHas('room_blocks', [
            'id' => $id,
            'tenant_id' => $context['tenant']->id,
            'room_id' => $context['room']->id,
            'status' => 'active',
        ]);

        $deleteResponse = $this->actingAs($context['user'])
            ->deleteJson('/api/schedule/room-blocks/' . $id);

        $deleteResponse->assertOk();

        $this->assertDatabaseHas('room_blocks', [
            'id' => $id,
            'status' => 'cancelled',
        ]);
    }

    public function test_user_without_business_hours_permission_cannot_create_business_hours(): void
    {
        $context = $this->createContext(
            'NoHoursPermission',
            []
        );

        $response = $this->actingAs($context['user'])
            ->postJson('/api/schedule/business-hours', [
                'day_of_week' => $context['start']->dayOfWeek,
                'start_time' => '09:00',
                'end_time' => '18:00',
                'effective_from' => $context['start']->toDateString(),
            ]);

        $response->assertForbidden();

        $this->assertDatabaseMissing('studio_business_hours', [
            'tenant_id' => $context['tenant']->id,
        ]);
    }

    public function test_owner_can_update_business_hours(): void
    {
        $context = $this->createContext('UpdateHours');

        $create = $this->actingAs($context['user'])
            ->postJson('/api/schedule/business-hours', [
                'day_of_week' => $context['start']->dayOfWeek,
                'start_time' => '09:00',
                'end_time' => '18:00',
                'effective_from' => $context['start']->toDateString(),
            ]);

        $create->assertCreated();

        $id = $create->json('business_hour.id');

        $response = $this->actingAs($context['user'])
            ->putJson('/api/schedule/business-hours/' . $id, [
                'day_of_week' => $context['start']->dayOfWeek,
                'start_time' => '08:00',
                'end_time' => '17:00',
                'effective_from' => $context['start']->toDateString(),
                'effective_until' => null,
            ]);

        $response->assertOk();

        $this->assertDatabaseHas('studio_business_hours', [
            'id' => $id,
            'tenant_id' => $context['tenant']->id,
            'start_time' => '08:00:00',
            'end_time' => '17:00:00',
            'is_active' => true,
        ]);
    }

    public function test_owner_can_update_a_closure(): void
    {
        $context = $this->createContext('UpdateClosure');

        $start = $context['start']->setTime(12, 0);

        $create = $this->actingAs($context['user'])
            ->postJson('/api/schedule/closures', [
                'title' => 'Chiusura iniziale',
                'type' => 'special_closure',
                'start_at' => $start->format('Y-m-d H:i'),
                'end_at' => $start->addHour()->format('Y-m-d H:i'),
            ]);

        $create->assertCreated();

        $id = $create->json('closure.id');

        $newStart = $start->addHours(2);

        $response = $this->actingAs($context['user'])
            ->putJson('/api/schedule/closures/' . $id, [
                'title' => 'Chiusura aggiornata',
                'type' => 'holiday',
                'start_at' => $newStart->format('Y-m-d H:i'),
                'end_at' => $newStart->addHour()->format('Y-m-d H:i'),
                'reason' => 'Chiusura aggiornata nei test.',
            ]);

        $response->assertOk();

        $this->assertDatabaseHas('studio_closures', [
            'id' => $id,
            'tenant_id' => $context['tenant']->id,
            'title' => 'Chiusura aggiornata',
            'type' => 'holiday',
            'is_active' => true,
        ]);
    }

    public function test_owner_can_update_dentist_availability(): void
    {
        $context = $this->createContext('UpdateAvailability');

        $create = $this->actingAs($context['user'])
            ->postJson('/api/schedule/availabilities', [
                'dentist_id' => $context['dentist']->id,
                'day_of_week' => $context['start']->dayOfWeek,
                'start_time' => '09:00',
                'end_time' => '18:00',
                'effective_from' => $context['start']->toDateString(),
            ]);

        $create->assertCreated();

        $id = $create->json('availability.id');

        $response = $this->actingAs($context['user'])
            ->putJson('/api/schedule/availabilities/' . $id, [
                'day_of_week' => $context['start']->dayOfWeek,
                'start_time' => '08:00',
                'end_time' => '17:00',
                'effective_from' => $context['start']->toDateString(),
                'effective_until' => null,
            ]);

        $response->assertOk();

        $this->assertDatabaseHas('dentist_availabilities', [
            'id' => $id,
            'tenant_id' => $context['tenant']->id,
            'dentist_id' => $context['dentist']->id,
            'start_time' => '08:00:00',
            'end_time' => '17:00:00',
            'is_active' => true,
        ]);
    }

    public function test_owner_can_update_a_room_block(): void
    {
        $context = $this->createContext('UpdateRoomBlock');

        $start = $context['start']->setTime(12, 0);

        $create = $this->actingAs($context['user'])
            ->postJson('/api/schedule/room-blocks', [
                'room_id' => $context['room']->id,
                'start_at' => $start->format('Y-m-d H:i'),
                'end_at' => $start->addHour()->format('Y-m-d H:i'),
                'type' => 'maintenance',
                'reason' => 'Blocco iniziale.',
            ]);

        $create->assertCreated();

        $id = $create->json('room_block.id');

        $newStart = $start->addHours(2);

        $response = $this->actingAs($context['user'])
            ->putJson('/api/schedule/room-blocks/' . $id, [
                'start_at' => $newStart->format('Y-m-d H:i'),
                'end_at' => $newStart->addHour()->format('Y-m-d H:i'),
                'type' => 'cleaning',
                'reason' => 'Pulizia programmata.',
            ]);

        $response->assertOk();

        $this->assertDatabaseHas('room_blocks', [
            'id' => $id,
            'tenant_id' => $context['tenant']->id,
            'room_id' => $context['room']->id,
            'type' => 'cleaning',
            'status' => 'active',
            'reason' => 'Pulizia programmata.',
        ]);
    }

    public function test_overlapping_business_hours_are_rejected(): void
    {
        $context = $this->createContext('OverlapHours');

        $payload = [
            'day_of_week' => $context['start']->dayOfWeek,
            'start_time' => '09:00',
            'end_time' => '13:00',
            'effective_from' => $context['start']->toDateString(),
        ];

        $this->actingAs($context['user'])
            ->postJson('/api/schedule/business-hours', $payload)
            ->assertCreated();

        $response = $this->actingAs($context['user'])
            ->postJson('/api/schedule/business-hours', [
                ...$payload,
                'start_time' => '12:00',
                'end_time' => '17:00',
            ]);

        $response->assertUnprocessable();
    }

    public function test_overlapping_dentist_availability_is_rejected(): void
    {
        $context = $this->createContext('OverlapAvailability');

        $payload = [
            'dentist_id' => $context['dentist']->id,
            'day_of_week' => $context['start']->dayOfWeek,
            'start_time' => '09:00',
            'end_time' => '13:00',
            'effective_from' => $context['start']->toDateString(),
        ];

        $this->actingAs($context['user'])
            ->postJson('/api/schedule/availabilities', $payload)
            ->assertCreated();

        $response = $this->actingAs($context['user'])
            ->postJson('/api/schedule/availabilities', [
                ...$payload,
                'start_time' => '12:00',
                'end_time' => '17:00',
            ]);

        $response->assertUnprocessable();
    }

    public function test_overlapping_closures_are_rejected(): void
    {
        $context = $this->createContext('OverlapClosure');

        $start = $context['start']->setTime(12, 0);

        $this->actingAs($context['user'])
            ->postJson('/api/schedule/closures', [
                'title' => 'Prima chiusura',
                'type' => 'special_closure',
                'start_at' => $start->format('Y-m-d H:i'),
                'end_at' => $start->addHour()->format('Y-m-d H:i'),
            ])
            ->assertCreated();

        $overlapStart = $start->addMinutes(30);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/schedule/closures', [
                'title' => 'Seconda chiusura',
                'type' => 'special_closure',
                'start_at' => $overlapStart->format('Y-m-d H:i'),
                'end_at' => $overlapStart->addHour()->format('Y-m-d H:i'),
            ]);

        $response->assertUnprocessable();
    }

    public function test_overlapping_room_blocks_are_rejected(): void
    {
        $context = $this->createContext('OverlapRoomBlock');

        $start = $context['start']->setTime(12, 0);

        $this->actingAs($context['user'])
            ->postJson('/api/schedule/room-blocks', [
                'room_id' => $context['room']->id,
                'start_at' => $start->format('Y-m-d H:i'),
                'end_at' => $start->addHour()->format('Y-m-d H:i'),
                'type' => 'maintenance',
            ])
            ->assertCreated();

        $overlapStart = $start->addMinutes(30);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/schedule/room-blocks', [
                'room_id' => $context['room']->id,
                'start_at' => $overlapStart->format('Y-m-d H:i'),
                'end_at' => $overlapStart->addHour()->format('Y-m-d H:i'),
                'type' => 'repair',
            ]);

        $response->assertUnprocessable();
    }

    public function test_owner_can_reject_a_pending_time_off_request(): void
    {
        $context = $this->createContext('RejectTimeOff');

        $start = $context['start']->setTime(12, 0);

        $create = $this->actingAs($context['user'])
            ->postJson('/api/schedule/time-off', [
                'dentist_id' => $context['dentist']->id,
                'start_at' => $start->format('Y-m-d H:i'),
                'end_at' => $start->addHour()->format('Y-m-d H:i'),
                'type' => 'vacation',
                'reason' => 'Richiesta da rifiutare.',
            ]);

        $create->assertCreated()
            ->assertJsonPath('time_off.status', 'pending');

        $id = $create->json('time_off.id');

        $response = $this->actingAs($context['user'])
            ->patchJson('/api/schedule/time-off/' . $id . '/review', [
                'decision' => 'rejected',
            ]);

        $response->assertOk()
            ->assertJsonPath('time_off.status', 'rejected');

        $this->assertDatabaseHas('dentist_time_off', [
            'id' => $id,
            'tenant_id' => $context['tenant']->id,
            'status' => 'rejected',
        ]);
    }

    public function test_user_cannot_update_another_tenant_business_hours(): void
    {
        $firstContext = $this->createContext('TenantHoursA');

        $create = $this->actingAs($firstContext['user'])
            ->postJson('/api/schedule/business-hours', [
                'day_of_week' => $firstContext['start']->dayOfWeek,
                'start_time' => '09:00',
                'end_time' => '18:00',
                'effective_from' => $firstContext['start']->toDateString(),
            ]);

        $create->assertCreated();

        $id = $create->json('business_hour.id');

        $secondContext = $this->createContext('TenantHoursB');

        $response = $this->actingAs($secondContext['user'])
            ->putJson('/api/schedule/business-hours/' . $id, [
                'day_of_week' => $secondContext['start']->dayOfWeek,
                'start_time' => '08:00',
                'end_time' => '17:00',
                'effective_from' => $secondContext['start']->toDateString(),
            ]);

        $response->assertNotFound();

        $this->assertDatabaseHas('studio_business_hours', [
            'id' => $id,
            'tenant_id' => $firstContext['tenant']->id,
            'start_time' => '09:00:00',
            'end_time' => '18:00:00',
            'is_active' => true,
        ]);
    }

    public function test_business_hours_cannot_be_reduced_beyond_an_existing_appointment(): void
    {
        $context = $this->createContext('HoursAppointmentConflict');
        $appointment = $this->createOperationalAppointment($context, 'HoursConflict');

        $create = $this->actingAs($context['user'])
            ->postJson('/api/schedule/business-hours', [
                'day_of_week' => $context['start']->dayOfWeek,
                'start_time' => '09:00',
                'end_time' => '18:00',
                'effective_from' => $context['start']->toDateString(),
                'effective_until' => null,
            ]);

        $create->assertCreated();

        $businessHourId = $create->json('business_hour.id');

        $response = $this->actingAs($context['user'])
            ->putJson('/api/schedule/business-hours/' . $businessHourId, [
                'day_of_week' => $context['start']->dayOfWeek,
                'start_time' => '11:00',
                'end_time' => '18:00',
                'effective_from' => $context['start']->toDateString(),
                'effective_until' => null,
            ]);

        $response->assertUnprocessable();

        $this->assertDatabaseHas('studio_business_hours', [
            'id' => $businessHourId,
            'tenant_id' => $context['tenant']->id,
            'start_time' => '09:00:00',
            'end_time' => '18:00:00',
            'is_active' => true,
        ]);

        $this->assertDatabaseHas('appointments', [
            'id' => $appointment['id'],
            'status' => 'scheduled',
        ]);
    }

    public function test_dentist_availability_cannot_be_reduced_beyond_an_existing_appointment(): void
    {
        $context = $this->createContext('AvailabilityAppointmentConflict');
        $appointment = $this->createOperationalAppointment($context, 'AvailabilityConflict');

        $availabilityId = $appointment['availability']->id;

        $response = $this->actingAs($context['user'])
            ->putJson('/api/schedule/availabilities/' . $availabilityId, [
                'day_of_week' => $context['start']->dayOfWeek,
                'start_time' => '11:00',
                'end_time' => '18:00',
                'effective_from' => $context['start']->toDateString(),
                'effective_until' => null,
            ]);

        $response->assertUnprocessable();

        $this->assertDatabaseHas('dentist_availabilities', [
            'id' => $availabilityId,
            'tenant_id' => $context['tenant']->id,
            'dentist_id' => $context['dentist']->id,
            'start_time' => '09:00',
            'end_time' => '18:00',
            'is_active' => true,
        ]);

        $this->assertDatabaseHas('appointments', [
            'id' => $appointment['id'],
            'status' => 'scheduled',
        ]);
    }

    public function test_time_off_cannot_be_approved_when_it_overlaps_an_existing_appointment(): void
    {
        $context = $this->createContext('TimeOffAppointmentConflict');
        $appointment = $this->createOperationalAppointment($context, 'TimeOffConflict');

        $create = $this->actingAs($context['user'])
            ->postJson('/api/schedule/time-off', [
                'dentist_id' => $context['dentist']->id,
                'start_at' => $appointment['start']->format('Y-m-d H:i'),
                'end_at' => $appointment['end']->format('Y-m-d H:i'),
                'type' => 'vacation',
                'reason' => 'Verifica conflitto con appuntamento.',
            ]);

        $create->assertCreated()
            ->assertJsonPath('time_off.status', 'pending');

        $timeOffId = $create->json('time_off.id');

        $review = $this->actingAs($context['user'])
            ->patchJson('/api/schedule/time-off/' . $timeOffId . '/review', [
                'decision' => 'approved',
            ]);

        $review->assertUnprocessable();

        $this->assertDatabaseHas('dentist_time_off', [
            'id' => $timeOffId,
            'tenant_id' => $context['tenant']->id,
            'dentist_id' => $context['dentist']->id,
            'status' => 'pending',
        ]);

        $this->assertDatabaseHas('appointments', [
            'id' => $appointment['id'],
            'status' => 'scheduled',
        ]);
    }

    public function test_room_block_cannot_be_created_over_an_existing_appointment(): void
    {
        $context = $this->createContext('RoomBlockAppointmentConflict');
        $appointment = $this->createOperationalAppointment($context, 'RoomBlockConflict');

        $blockStart = $appointment['start']->addMinutes(30);
        $blockEnd = $appointment['end']->addMinutes(30);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/schedule/room-blocks', [
                'room_id' => $context['room']->id,
                'start_at' => $blockStart->format('Y-m-d H:i'),
                'end_at' => $blockEnd->format('Y-m-d H:i'),
                'type' => 'maintenance',
                'reason' => 'Verifica conflitto con appuntamento.',
            ]);

        $response->assertUnprocessable();

        $this->assertDatabaseMissing('room_blocks', [
            'tenant_id' => $context['tenant']->id,
            'room_id' => $context['room']->id,
            'status' => 'active',
        ]);

        $this->assertDatabaseHas('appointments', [
            'id' => $appointment['id'],
            'status' => 'scheduled',
        ]);
    }
}
