<?php

namespace Tests\Feature;

use App\Models\Dentist;
use App\Models\DentistAvailability;
use App\Models\DentistTimeOff;
use App\Models\Equipment;
use App\Models\EquipmentMaintenance;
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

class AppointmentApiTest extends TestCase
{
    use RefreshDatabase;

    private function createTenantContext(
        string $suffix,
        bool $grantPermissions = true
    ): array {
        $tenant = Tenant::create([
            'name' => 'Appointment Studio '.$suffix,
            'slug' => 'appointment-studio-'.strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => 'Owner '.$suffix,
            'slug' => 'appointment-owner-'.strtolower($suffix),
            'scope' => 'tenant',
            'description' => 'Appointment API test role.',
        ]);

        $user = User::create([
            'name' => 'Owner '.$suffix,
            'email' => strtolower($suffix).'@appointment-test.example',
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
            $permissionSlugs = [
                'appointments.create',
                'appointments.update',
                'appointments.status.update',
                'appointments.cancel',
                'calendar.view',
            ];

            foreach ($permissionSlugs as $slug) {
                $permission = Permission::firstOrCreate(
                    ['slug' => $slug],
                    [
                        'name' => $slug,
                        'scope' => 'tenant',
                        'description' => 'Appointment test permission.',
                    ]
                );

                DB::table('role_permissions')->insertOrIgnore([
                    'role_id' => $role->id,
                    'permission_id' => $permission->id,
                    'created_at' => now(),
                ]);
            }
        }

        return [
            'tenant' => $tenant,
            'user' => $user,
            'role' => $role,
            'membership' => $membership,
        ];
    }

    private function createResources(
        array $context,
        string $suffix
    ): array {
        $tenant = $context['tenant'];
        $membership = $context['membership'];

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDay()
            ->setTime(10, 0, 0);

        $end = $start->addHour();

        $patient = Patient::create([
            'tenant_id' => $tenant->id,
            'patient_number' => 'PAT-'.strtoupper($suffix),
            'first_name' => 'Patient',
            'last_name' => $suffix,
            'email' => strtolower($suffix).'@patient-test.example',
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
            'name' => 'Sala '.$suffix,
            'code' => 'ROOM-'.strtoupper($suffix),
            'type' => 'Dental chair',
            'capacity' => 1,
            'is_active' => true,
        ]);

        $treatment = Treatment::create([
            'tenant_id' => $tenant->id,
            'code' => 'TRT-'.strtoupper($suffix),
            'name' => 'Controllo '.$suffix,
            'description' => 'Trattamento dimostrativo.',
            'duration_minutes' => 60,
            'price' => 80,
            'is_active' => true,
        ]);

        DentistAvailability::create([
            'tenant_id' => $tenant->id,
            'dentist_id' => $dentist->id,
            'day_of_week' => $start->dayOfWeek,
            'start_time' => '09:00:00',
            'end_time' => '18:00:00',
            'effective_from' => $start->toDateString(),
            'effective_until' => null,
            'is_active' => true,
        ]);

        return [
            'patient' => $patient,
            'dentist' => $dentist,
            'room' => $room,
            'treatment' => $treatment,
            'start' => $start,
            'end' => $end,
        ];
    }

    private function createEquipment(
        array $context,
        ?int $roomId,
        string $suffix,
        string $status = 'operational'
    ): Equipment {
        return Equipment::create([
            'tenant_id' => $context['tenant']->id,
            'room_id' => $roomId,
            'code' => 'EQ-'.strtoupper($suffix),
            'name' => 'Attrezzatura '.$suffix,
            'category' => 'Diagnostica',
            'brand' => 'ClinicFlow Test',
            'model' => 'Model X',
            'serial_number' => 'SN-'.strtoupper($suffix),
            'description' => 'Attrezzatura di test.',
            'status' => $status,
        ]);
    }

    /**
     * Create another dentist, patient and room in the same tenant.
     */
    private function createAdditionalResources(
        array $context,
        string $suffix
    ): array {
        $tenant = $context['tenant'];
        $role = $context['role'];

        $user = User::create([
            'name' => 'Professional '.$suffix,
            'email' => strtolower($suffix).'@appointment-test.example',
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

        $dentist = Dentist::create([
            'tenant_id' => $tenant->id,
            'tenant_user_id' => $membership->id,
            'specialization' => 'Odontoiatria generale',
            'calendar_color' => '#06B6D4',
            'is_active' => true,
        ]);

        $patient = Patient::create([
            'tenant_id' => $tenant->id,
            'patient_number' => 'PAT-'.strtoupper($suffix),
            'first_name' => 'Patient',
            'last_name' => $suffix,
            'is_active' => true,
        ]);

        $room = Room::create([
            'tenant_id' => $tenant->id,
            'name' => 'Sala '.$suffix,
            'code' => 'ROOM-'.strtoupper($suffix),
            'type' => 'Dental chair',
            'capacity' => 1,
            'is_active' => true,
        ]);

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDay()
            ->setTime(10, 0, 0);

        DentistAvailability::create([
            'tenant_id' => $tenant->id,
            'dentist_id' => $dentist->id,
            'day_of_week' => $start->dayOfWeek,
            'start_time' => '09:00:00',
            'end_time' => '18:00:00',
            'effective_from' => $start->toDateString(),
            'effective_until' => null,
            'is_active' => true,
        ]);

        return [
            'user' => $user,
            'membership' => $membership,
            'dentist' => $dentist,
            'patient' => $patient,
            'room' => $room,
        ];
    }

    private function appointmentPayload(
        array $resources,
        array $overrides = []
    ): array {
        $payload = [
            'patient_id' => $resources['patient']->id,
            'dentist_id' => $resources['dentist']->id,
            'room_id' => $resources['room']->id,
            'start_at' => $resources['start']->format('Y-m-d H:i:s'),
            'end_at' => $resources['end']->format('Y-m-d H:i:s'),
            'title' => 'Visita dimostrativa',
            'notes' => 'Nota organizzativa di test.',
            'treatments' => [
                [
                    'treatment_id' => $resources['treatment']->id,
                    'quantity' => 1,
                ],
            ],
        ];

        return array_replace($payload, $overrides);
    }

    private function createAppointment(
        array $context,
        array $resources
    ): int {
        $response = $this->actingAs($context['user'])
            ->postJson(
                '/api/appointments',
                $this->appointmentPayload($resources)
            );

        $response->assertCreated();

        return (int) $response->json('appointment.id');
    }

    /**
     * Create another active tenant member with a specific permission.
     */
    private function createNotificationRecipient(
        array $context,
        string $suffix,
        string $permissionSlug
    ): User {
        $slug = strtolower(
            preg_replace('/[^a-z0-9]+/i', '-', $suffix) ?? $suffix
        );

        $role = Role::create([
            'name' => 'Notification Reader '.$suffix,
            'slug' => 'appointment-notification-reader-'.$slug,
            'scope' => 'tenant',
            'description' => 'Notification integration test role.',
        ]);

        $user = User::create([
            'name' => 'Notification Reader '.$suffix,
            'email' => $slug.'@appointment-test.example',
            'password' => 'ClinicFlow-Test-2027!',
        ]);

        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();

        TenantUser::create([
            'tenant_id' => $context['tenant']->id,
            'user_id' => $user->id,
            'role_id' => $role->id,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        $permission = Permission::firstOrCreate(
            ['slug' => $permissionSlug],
            [
                'name' => $permissionSlug,
                'scope' => 'tenant',
                'description' => 'Notification integration test permission.',
            ]
        );

        DB::table('role_permissions')->insertOrIgnore([
            'role_id' => $role->id,
            'permission_id' => $permission->id,
            'created_at' => now(),
        ]);

        return $user;
    }

    public function test_creating_appointment_notifies_other_calendar_members(): void
    {
        $context = $this->createTenantContext('CreateNotification');
        $resources = $this->createResources(
            $context,
            'CREATE-NOTIFICATION'
        );

        $recipient = $this->createNotificationRecipient(
            $context,
            'CreateRecipient',
            'calendar.view'
        );

        $response = $this->actingAs($context['user'])
            ->postJson(
                '/api/appointments',
                $this->appointmentPayload($resources)
            );

        $response->assertCreated();

        $appointmentId = (int) $response->json('appointment.id');

        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $recipient->id,
            'type' => 'appointment',
            'event_key' => 'appointment:'.$appointmentId.':created',
        ]);

        $this->assertDatabaseMissing('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event_key' => 'appointment:'.$appointmentId.':created',
        ]);

        $this->assertDatabaseCount('notifications', 1);
    }

    public function test_confirming_appointment_notifies_other_calendar_members(): void
    {
        $context = $this->createTenantContext('ConfirmNotification');

        $resources = $this->createResources(
            $context,
            'CONFIRM-NOTIFICATION'
        );

        $appointmentId = $this->createAppointment(
            $context,
            $resources
        );

        $recipient = $this->createNotificationRecipient(
            $context,
            'ConfirmRecipient',
            'calendar.view'
        );

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/appointments/'.$appointmentId.'/status',
                ['status' => 'confirmed']
            )
            ->assertOk()
            ->assertJsonPath('appointment.status', 'confirmed');

        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $recipient->id,
            'type' => 'appointment',
            'event_key' => 'appointment:'.$appointmentId.':confirmed',
        ]);

        $this->assertDatabaseMissing('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event_key' => 'appointment:'.$appointmentId.':confirmed',
        ]);

        $this->assertDatabaseCount('notifications', 1);
    }

    public function test_cancelling_appointment_notifies_other_calendar_members(): void
    {
        $context = $this->createTenantContext('CancelNotification');

        $resources = $this->createResources(
            $context,
            'CANCEL-NOTIFICATION'
        );

        $appointmentId = $this->createAppointment(
            $context,
            $resources
        );

        $recipient = $this->createNotificationRecipient(
            $context,
            'CancelRecipient',
            'calendar.view'
        );

        $this->actingAs($context['user'])
            ->deleteJson(
                '/api/appointments/'.$appointmentId,
                ['cancellation_reason' => 'Cancellazione di test.']
            )
            ->assertOk()
            ->assertJsonPath('appointment.status', 'cancelled');

        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $recipient->id,
            'type' => 'appointment',
            'event_key' => 'appointment:'.$appointmentId.':cancelled',
        ]);

        $this->assertDatabaseMissing('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event_key' => 'appointment:'.$appointmentId.':cancelled',
        ]);

        $this->assertDatabaseCount('notifications', 1);
    }

    public function test_user_can_create_an_appointment_with_treatment_snapshot(): void
    {
        $context = $this->createTenantContext('Create');

        $resources = $this->createResources($context, 'CREATE');

        $response = $this->actingAs($context['user'])
            ->postJson(
                '/api/appointments',
                $this->appointmentPayload($resources)
            );

        $response->assertCreated()
            ->assertJsonPath('appointment.status', 'scheduled')
            ->assertJsonPath(
                'appointment.patient.name',
                'Patient CREATE'
            )
            ->assertJsonPath(
                'appointment.room.name',
                'Sala CREATE'
            );

        $appointmentId = $response->json('appointment.id');

        $this->assertDatabaseHas('appointments', [
            'id' => $appointmentId,
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $resources['patient']->id,
            'dentist_id' => $resources['dentist']->id,
            'room_id' => $resources['room']->id,
            'status' => 'scheduled',
        ]);

        $this->assertDatabaseHas('appointment_treatments', [
            'appointment_id' => $appointmentId,
            'treatment_id' => $resources['treatment']->id,
            'price' => 80,
            'duration_minutes' => 60,
            'quantity' => 1,
        ]);
    }

    public function test_appointment_rejects_dentist_overlap(): void
    {
        $context = $this->createTenantContext('DentistConflict');

        $resources = $this->createResources(
            $context,
            'DENTISTCONFLICT'
        );

        $this->createAppointment($context, $resources);

        $additional = $this->createAdditionalResources(
            $context,
            'DENTISTOTHER'
        );

        $overlapStart = $resources['start']->addMinutes(30);
        $overlapEnd = $overlapStart->addHour();

        $payload = $this->appointmentPayload($resources, [
            'patient_id' => $additional['patient']->id,
            'start_at' => $overlapStart->format('Y-m-d H:i:s'),
            'end_at' => $overlapEnd->format('Y-m-d H:i:s'),
        ]);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['dentist_id']);
    }

    public function test_appointment_rejects_room_overlap(): void
    {
        $context = $this->createTenantContext('RoomConflict');

        $resources = $this->createResources(
            $context,
            'ROOMCONFLICT'
        );

        $this->createAppointment($context, $resources);

        $additional = $this->createAdditionalResources(
            $context,
            'ROOMOTHER'
        );

        $overlapStart = $resources['start']->addMinutes(30);
        $overlapEnd = $overlapStart->addHour();

        $payload = $this->appointmentPayload($resources, [
            'patient_id' => $additional['patient']->id,
            'dentist_id' => $additional['dentist']->id,
            'start_at' => $overlapStart->format('Y-m-d H:i:s'),
            'end_at' => $overlapEnd->format('Y-m-d H:i:s'),
        ]);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['room_id']);
    }

    public function test_appointment_rejects_patient_overlap(): void
    {
        $context = $this->createTenantContext('PatientConflict');

        $resources = $this->createResources(
            $context,
            'PATIENTCONFLICT'
        );

        $this->createAppointment($context, $resources);

        $additional = $this->createAdditionalResources(
            $context,
            'PATIENTOTHER'
        );

        $overlapStart = $resources['start']->addMinutes(30);
        $overlapEnd = $overlapStart->addHour();

        $payload = $this->appointmentPayload($resources, [
            'dentist_id' => $additional['dentist']->id,
            'room_id' => $additional['room']->id,
            'start_at' => $overlapStart->format('Y-m-d H:i:s'),
            'end_at' => $overlapEnd->format('Y-m-d H:i:s'),
        ]);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['patient_id']);
    }

    public function test_appointment_rejects_time_outside_dentist_availability(): void
    {
        $context = $this->createTenantContext('OutsideAvailability');

        $resources = $this->createResources(
            $context,
            'OUTSIDE'
        );

        $start = $resources['start']->setTime(7, 0, 0);
        $end = $start->addHour();

        $payload = $this->appointmentPayload($resources, [
            'start_at' => $start->format('Y-m-d H:i:s'),
            'end_at' => $end->format('Y-m-d H:i:s'),
        ]);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['start_at']);
    }

    public function test_appointment_rejects_approved_dentist_absence(): void
    {
        $context = $this->createTenantContext('TimeOff');

        $resources = $this->createResources($context, 'TIMEOFF');

        DentistTimeOff::create([
            'tenant_id' => $context['tenant']->id,
            'dentist_id' => $resources['dentist']->id,
            'start_at' => $resources['start']->utc()->toDateTimeString(),
            'end_at' => $resources['end']->utc()->toDateTimeString(),
            'type' => 'vacation',
            'reason' => 'Test absence',
            'status' => 'approved',
            'created_by' => $context['user']->id,
        ]);

        $response = $this->actingAs($context['user'])
            ->postJson(
                '/api/appointments',
                $this->appointmentPayload($resources)
            );

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['start_at']);
    }

    public function test_user_can_reschedule_an_appointment(): void
    {
        $context = $this->createTenantContext('Reschedule');

        $resources = $this->createResources(
            $context,
            'RESCHEDULE'
        );

        $appointmentId = $this->createAppointment(
            $context,
            $resources
        );

        $newStart = $resources['start']->addHours(2);
        $newEnd = $newStart->addHour();

        $response = $this->actingAs($context['user'])
            ->putJson('/api/appointments/'.$appointmentId, [
                'start_at' => $newStart->format('Y-m-d H:i:s'),
                'end_at' => $newEnd->format('Y-m-d H:i:s'),
                'title' => 'Visita riprogrammata',
            ]);

        $response->assertOk()
            ->assertJsonPath(
                'appointment.title',
                'Visita riprogrammata'
            );

        $this->assertDatabaseHas('appointments', [
            'id' => $appointmentId,
            'status' => 'scheduled',
            'title' => 'Visita riprogrammata',
        ]);
    }

    public function test_user_can_update_appointment_status_in_order(): void
    {
        $context = $this->createTenantContext('StatusFlow');

        $resources = $this->createResources(
            $context,
            'STATUSFLOW'
        );

        $appointmentId = $this->createAppointment(
            $context,
            $resources
        );

        foreach ([
            'confirmed',
            'checked_in',
            'in_progress',
            'completed',
        ] as $status) {
            $response = $this->actingAs($context['user'])
                ->patchJson(
                    '/api/appointments/'.$appointmentId.'/status',
                    ['status' => $status]
                );

            $response->assertOk()
                ->assertJsonPath('appointment.status', $status);
        }

        $this->assertDatabaseHas('appointments', [
            'id' => $appointmentId,
            'status' => 'completed',
        ]);
    }

    public function test_invalid_status_transition_is_rejected(): void
    {
        $context = $this->createTenantContext('InvalidStatus');

        $resources = $this->createResources(
            $context,
            'INVALIDSTATUS'
        );

        $appointmentId = $this->createAppointment(
            $context,
            $resources
        );

        $response = $this->actingAs($context['user'])
            ->patchJson(
                '/api/appointments/'.$appointmentId.'/status',
                ['status' => 'completed']
            );

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);
    }

    public function test_cancellation_preserves_the_appointment_record(): void
    {
        $context = $this->createTenantContext('Cancellation');

        $resources = $this->createResources(
            $context,
            'CANCELLATION'
        );

        $appointmentId = $this->createAppointment(
            $context,
            $resources
        );

        $response = $this->actingAs($context['user'])
            ->deleteJson(
                '/api/appointments/'.$appointmentId,
                [
                    'cancellation_reason' => 'Richiesta del paziente.',
                ]
            );

        $response->assertOk()
            ->assertJsonPath(
                'appointment.status',
                'cancelled'
            );

        $this->assertDatabaseHas('appointments', [
            'id' => $appointmentId,
            'status' => 'cancelled',
            'cancellation_reason' => 'Richiesta del paziente.',
        ]);
    }

    public function test_appointment_rejects_patient_from_another_tenant(): void
    {
        $context = $this->createTenantContext('TenantAlpha');
        $otherContext = $this->createTenantContext('TenantBeta');

        $resources = $this->createResources(
            $context,
            'TENANTALPHA'
        );

        $otherResources = $this->createResources(
            $otherContext,
            'TENANTBETA'
        );

        $payload = $this->appointmentPayload($resources, [
            'patient_id' => $otherResources['patient']->id,
        ]);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['patient_id']);
    }

    public function test_user_without_create_permission_cannot_create_appointment(): void
    {
        $context = $this->createTenantContext(
            'NoCreatePermission',
            grantPermissions: false
        );

        $resources = $this->createResources(
            $context,
            'NOPERMISSION'
        );

        $response = $this->actingAs($context['user'])
            ->postJson(
                '/api/appointments',
                $this->appointmentPayload($resources)
            );

        $response->assertForbidden();
    }

    public function test_treatment_duration_must_match_appointment_duration(): void
    {
        $context = $this->createTenantContext('Duration');

        $resources = $this->createResources(
            $context,
            'DURATION'
        );

        $shortEnd = $resources['start']->addMinutes(30);

        $payload = $this->appointmentPayload($resources, [
            'end_at' => $shortEnd->format('Y-m-d H:i:s'),
        ]);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['treatments']);
    }

    public function test_appointment_can_be_created_with_operational_equipment(): void
    {
        $context = $this->createTenantContext('EquipmentAssign');
        $resources = $this->createResources($context, 'EQUIPASSIGN');

        $equipment = $this->createEquipment(
            $context,
            $resources['room']->id,
            'ASSIGN'
        );

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $this->appointmentPayload(
                $resources,
                [
                    'equipment_ids' => [$equipment->id],
                ]
            ));

        $response->assertCreated()
            ->assertJsonPath(
                'appointment.equipments.0.id',
                $equipment->id
            )
            ->assertJsonPath(
                'appointment.equipments.0.name',
                $equipment->name
            );

        $appointmentId = $response->json('appointment.id');

        $this->assertDatabaseHas('appointment_equipment', [
            'tenant_id' => $context['tenant']->id,
            'appointment_id' => $appointmentId,
            'equipment_id' => $equipment->id,
        ]);
    }

    public function test_appointment_rejects_equipment_already_reserved_by_another_appointment(): void
    {
        $context = $this->createTenantContext('EquipmentConflict');
        $resources = $this->createResources($context, 'EQUIPCONFLICT');

        // Shared equipment: it can be used in different rooms.
        $equipment = $this->createEquipment(
            $context,
            null,
            'CONFLICT'
        );

        $firstResponse = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $this->appointmentPayload(
                $resources,
                [
                    'equipment_ids' => [$equipment->id],
                ]
            ));

        $firstResponse->assertCreated();

        $additional = $this->createAdditionalResources(
            $context,
            'EQUIPCONFLICTOTHER'
        );

        // Different patient, dentist and room: only the equipment conflicts.
        $payload = $this->appointmentPayload($resources, [
            'patient_id' => $additional['patient']->id,
            'dentist_id' => $additional['dentist']->id,
            'room_id' => $additional['room']->id,
            'equipment_ids' => [$equipment->id],
        ]);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $payload);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['equipment_ids']);
    }

    public function test_appointment_rejects_equipment_during_scheduled_maintenance(): void
    {
        $context = $this->createTenantContext('EquipmentMaintenanceConflict');
        $resources = $this->createResources($context, 'EQUIPMAINTCONFLICT');

        $equipment = $this->createEquipment(
            $context,
            $resources['room']->id,
            'MAINTCONFLICT'
        );

        EquipmentMaintenance::create([
            'tenant_id' => $context['tenant']->id,
            'equipment_id' => $equipment->id,
            'type' => 'preventive',
            'status' => 'scheduled',
            'title' => 'Manutenzione preventiva',
            'description' => 'Intervento programmato di test.',
            'start_at' => $resources['start']->utc()->toDateTimeString(),
            'end_at' => $resources['end']->utc()->toDateTimeString(),
            'technician_name' => 'Tecnico Test',
            'created_by' => $context['user']->id,
        ]);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $this->appointmentPayload(
                $resources,
                [
                    'equipment_ids' => [$equipment->id],
                ]
            ));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['equipment_ids']);
    }

    public function test_appointment_rejects_equipment_assigned_to_another_room(): void
    {
        $context = $this->createTenantContext('EquipmentRoomMismatch');
        $resources = $this->createResources($context, 'EQUIPROOM');

        $additional = $this->createAdditionalResources(
            $context,
            'EQUIPROOMOTHER'
        );

        $equipment = $this->createEquipment(
            $context,
            $additional['room']->id,
            'ROOMMISMATCH'
        );

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $this->appointmentPayload(
                $resources,
                [
                    'equipment_ids' => [$equipment->id],
                ]
            ));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['equipment_ids']);
    }

    public function test_appointment_rejects_non_operational_equipment(): void
    {
        $context = $this->createTenantContext('EquipmentOutOfService');
        $resources = $this->createResources($context, 'EQUIPOUTOFSERVICE');

        $equipment = $this->createEquipment(
            $context,
            $resources['room']->id,
            'OUTOFSERVICE',
            'out_of_service'
        );

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $this->appointmentPayload(
                $resources,
                [
                    'equipment_ids' => [$equipment->id],
                ]
            ));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['equipment_ids']);
    }

    public function test_appointment_rejects_equipment_from_another_tenant(): void
    {
        $context = $this->createTenantContext('EquipmentTenantAlpha');
        $otherContext = $this->createTenantContext('EquipmentTenantBeta');

        $resources = $this->createResources(
            $context,
            'EQUIPTENANTALPHA'
        );

        $otherResources = $this->createResources(
            $otherContext,
            'EQUIPTENANTBETA'
        );

        $equipment = $this->createEquipment(
            $otherContext,
            $otherResources['room']->id,
            'FOREIGN'
        );

        $response = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $this->appointmentPayload(
                $resources,
                [
                    'equipment_ids' => [$equipment->id],
                ]
            ));

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['equipment_ids']);

        $this->assertDatabaseMissing('appointment_equipment', [
            'tenant_id' => $context['tenant']->id,
            'equipment_id' => $equipment->id,
        ]);
    }

    public function test_rescheduling_appointment_preserves_equipment_when_ids_are_omitted(): void
    {
        $context = $this->createTenantContext('EquipmentPreserve');
        $resources = $this->createResources($context, 'EQUIPPRESERVE');

        $equipment = $this->createEquipment(
            $context,
            $resources['room']->id,
            'PRESERVE'
        );

        $createResponse = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $this->appointmentPayload(
                $resources,
                [
                    'equipment_ids' => [$equipment->id],
                ]
            ));

        $createResponse->assertCreated();

        $appointmentId = (int) $createResponse->json('appointment.id');

        $newStart = $resources['start']->addHours(2);
        $newEnd = $newStart->addHour();

        $updateResponse = $this->actingAs($context['user'])
            ->putJson('/api/appointments/'.$appointmentId, [
                'start_at' => $newStart->format('Y-m-d H:i:s'),
                'end_at' => $newEnd->format('Y-m-d H:i:s'),
                'title' => 'Appuntamento riprogrammato',
            ]);

        $updateResponse->assertOk()
            ->assertJsonPath(
                'appointment.equipments.0.id',
                $equipment->id
            );

        $this->assertDatabaseHas('appointment_equipment', [
            'tenant_id' => $context['tenant']->id,
            'appointment_id' => $appointmentId,
            'equipment_id' => $equipment->id,
        ]);
    }

    public function test_updating_appointment_with_empty_equipment_ids_removes_assignments(): void
    {
        $context = $this->createTenantContext('EquipmentRemove');
        $resources = $this->createResources($context, 'EQUIPREMOVE');

        $equipment = $this->createEquipment(
            $context,
            $resources['room']->id,
            'REMOVE'
        );

        $createResponse = $this->actingAs($context['user'])
            ->postJson('/api/appointments', $this->appointmentPayload(
                $resources,
                [
                    'equipment_ids' => [$equipment->id],
                ]
            ));

        $createResponse->assertCreated();

        $appointmentId = (int) $createResponse->json('appointment.id');

        $updateResponse = $this->actingAs($context['user'])
            ->putJson('/api/appointments/'.$appointmentId, [
                'start_at' => $resources['start']->format('Y-m-d H:i:s'),
                'end_at' => $resources['end']->format('Y-m-d H:i:s'),
                'equipment_ids' => [],
            ]);

        $updateResponse->assertOk()
            ->assertJsonCount(0, 'appointment.equipments');

        $this->assertDatabaseMissing('appointment_equipment', [
            'tenant_id' => $context['tenant']->id,
            'appointment_id' => $appointmentId,
            'equipment_id' => $equipment->id,
        ]);
    }
}
