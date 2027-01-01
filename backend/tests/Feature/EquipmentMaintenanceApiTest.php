<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\Dentist;
use App\Models\Equipment;
use App\Models\EquipmentMaintenance;
use App\Models\Patient;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Room;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class EquipmentMaintenanceApiTest extends TestCase
{
    use RefreshDatabase;

    private const PERMISSIONS = [
        'equipment.view',
        'equipment.status.update',
        'equipment.maintenance.view',
        'equipment.maintenance.create',
        'equipment.maintenance.update',
        'equipment.maintenance.status.update',
    ];

    private function createContext(
        string $suffix,
        ?array $permissions = null
    ): array {
        $slug = Str::slug($suffix);

        $tenant = Tenant::create([
            'name' => 'Maintenance Studio ' . $suffix,
            'slug' => 'maintenance-studio-' . $slug,
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => 'Maintenance Owner ' . $suffix,
            'slug' => 'maintenance-owner-' . $slug,
            'scope' => 'tenant',
            'description' => 'Equipment maintenance test role.',
        ]);

        $user = User::create([
            'name' => 'Owner ' . $suffix,
            'email' => $slug . '@maintenance-test.example',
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

        foreach ($permissions ?? self::PERMISSIONS as $permissionSlug) {
            $permission = Permission::firstOrCreate(
                ['slug' => $permissionSlug],
                [
                    'name' => Str::headline($permissionSlug),
                    'scope' => 'tenant',
                    'description' => 'Maintenance API test permission.',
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

    private function createRoom(
        array $context,
        string $suffix
    ): Room {
        return Room::create([
            'tenant_id' => $context['tenant']->id,
            'name' => 'Sala ' . $suffix,
            'code' => 'ROOM-' . strtoupper($suffix),
            'type' => 'Dental chair',
            'capacity' => 1,
            'is_active' => true,
        ]);
    }

    private function createEquipment(
        array $context,
        string $suffix,
        string $status = 'operational'
    ): Equipment {
        return Equipment::create([
            'tenant_id' => $context['tenant']->id,
            'room_id' => null,
            'code' => 'EQ-' . strtoupper($suffix),
            'name' => 'Attrezzatura ' . $suffix,
            'category' => 'Diagnostica',
            'brand' => 'ClinicFlow Test',
            'model' => 'Model X',
            'serial_number' => 'SN-' . strtoupper($suffix),
            'description' => 'Attrezzatura di test.',
            'status' => $status,
        ]);
    }

    private function maintenancePayload(
        Equipment $equipment,
        CarbonImmutable $start,
        CarbonImmutable $end,
        string $type = 'preventive'
    ): array {
        return [
            'equipment_id' => $equipment->id,
            'type' => $type,
            'title' => 'Intervento ' . strtoupper($type),
            'description' => 'Intervento di manutenzione di test.',
            'start_at' => $start->format('Y-m-d H:i:s'),
            'end_at' => $end->format('Y-m-d H:i:s'),
            'technician_name' => 'Tecnico Test',
            'vendor_name' => 'Fornitore Test',
            'cost' => 120.50,
        ];
    }

    /**
     * Create an appointment using the specified equipment.
     */
    private function bookEquipment(
        array $context,
        Equipment $equipment,
        string $suffix,
        CarbonImmutable $start
    ): Appointment {
        $room = $this->createRoom($context, $suffix);

        $patient = Patient::create([
            'tenant_id' => $context['tenant']->id,
            'patient_number' => 'PAT-' . strtoupper($suffix),
            'first_name' => 'Patient',
            'last_name' => $suffix,
            'is_active' => true,
        ]);

        $dentist = Dentist::create([
            'tenant_id' => $context['tenant']->id,
            'tenant_user_id' => $context['membership']->id,
            'specialization' => 'Odontoiatria generale',
            'calendar_color' => '#8B5CF6',
            'is_active' => true,
        ]);

        $appointment = Appointment::create([
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'dentist_id' => $dentist->id,
            'room_id' => $room->id,
            'start_at' => $start->utc()->toDateTimeString(),
            'end_at' => $start->addHour()->utc()->toDateTimeString(),
            'status' => 'scheduled',
            'title' => 'Appuntamento di test',
            'created_by' => $context['user']->id,
        ]);

        DB::table('appointment_equipment')->insert([
            'tenant_id' => $context['tenant']->id,
            'appointment_id' => $appointment->id,
            'equipment_id' => $equipment->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $appointment;
    }

    public function test_owner_can_schedule_and_filter_preventive_maintenance(): void
    {
        $context = $this->createContext('Schedule');
        $equipment = $this->createEquipment($context, 'SCHEDULE');

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDays(2)
            ->setTime(10, 0, 0);

        $end = $start->addHour();

        $response = $this->actingAs($context['user'])
            ->postJson(
                '/api/equipment-maintenances',
                $this->maintenancePayload(
                    $equipment,
                    $start,
                    $end
                )
            );

        $response->assertCreated()
            ->assertJsonPath('maintenance.type', 'preventive')
            ->assertJsonPath('maintenance.status', 'scheduled')
            ->assertJsonPath(
                'maintenance.equipment.id',
                $equipment->id
            );

        $maintenanceId = (int) $response->json('maintenance.id');

        $this->assertDatabaseHas('equipment_maintenances', [
            'id' => $maintenanceId,
            'tenant_id' => $context['tenant']->id,
            'equipment_id' => $equipment->id,
            'type' => 'preventive',
            'status' => 'scheduled',
        ]);

        $this->actingAs($context['user'])
            ->getJson(
                '/api/equipment-maintenances?status=scheduled&type=preventive'
            )
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->actingAs($context['user'])
            ->getJson('/api/equipment-maintenances/' . $maintenanceId)
            ->assertOk()
            ->assertJsonPath('maintenance.id', $maintenanceId);
    }

    public function test_breakdown_marks_equipment_out_of_service(): void
    {
        $context = $this->createContext('Breakdown');

        $equipment = $this->createEquipment(
            $context,
            'BREAKDOWN'
        );

        $start = CarbonImmutable::now('Europe/Madrid')
            ->subMinutes(5);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/equipment-maintenances', [
                'equipment_id' => $equipment->id,
                'type' => 'breakdown',
                'title' => 'Guasto rilevato',
                'description' => 'L’attrezzatura non funziona.',
                'start_at' => $start->format('Y-m-d H:i:s'),
                'technician_name' => 'Tecnico Test',
            ]);

        $response->assertCreated()
            ->assertJsonPath('maintenance.status', 'reported');

        $this->assertDatabaseHas('equipments', [
            'id' => $equipment->id,
            'status' => 'out_of_service',
        ]);

        $this->assertDatabaseHas('equipment_maintenances', [
            'equipment_id' => $equipment->id,
            'type' => 'breakdown',
            'status' => 'reported',
        ]);
    }

    public function test_breakdown_can_be_reported_even_when_equipment_has_an_upcoming_appointment(): void
    {
        $context = $this->createContext('BreakdownBooked');

        $equipment = $this->createEquipment(
            $context,
            'BREAKDOWNBOOKED'
        );

        $appointmentStart = CarbonImmutable::now('Europe/Madrid')
            ->addDay()
            ->setTime(10, 0, 0);

        $this->bookEquipment(
            $context,
            $equipment,
            'BREAKDOWNBOOKED',
            $appointmentStart
        );

        $reportedAt = CarbonImmutable::now('Europe/Madrid');

        $response = $this->actingAs($context['user'])
            ->postJson('/api/equipment-maintenances', [
                'equipment_id' => $equipment->id,
                'type' => 'breakdown',
                'title' => 'Guasto prima della visita',
                'start_at' => $reportedAt->format('Y-m-d H:i:s'),
            ]);

        $response->assertCreated()
            ->assertJsonPath('maintenance.status', 'reported');

        $this->assertDatabaseHas('equipments', [
            'id' => $equipment->id,
            'status' => 'out_of_service',
        ]);
    }

    public function test_overlapping_scheduled_maintenances_are_rejected(): void
    {
        $context = $this->createContext('Overlap');
        $equipment = $this->createEquipment($context, 'OVERLAP');

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDays(3)
            ->setTime(10, 0, 0);

        $end = $start->addHours(2);

        $this->actingAs($context['user'])
            ->postJson(
                '/api/equipment-maintenances',
                $this->maintenancePayload(
                    $equipment,
                    $start,
                    $end
                )
            )
            ->assertCreated();

        $overlapStart = $start->addHour();
        $overlapEnd = $overlapStart->addHour();

        $this->actingAs($context['user'])
            ->postJson(
                '/api/equipment-maintenances',
                $this->maintenancePayload(
                    $equipment,
                    $overlapStart,
                    $overlapEnd
                )
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['start_at']);
    }

    public function test_preventive_maintenance_cannot_overlap_an_equipment_appointment(): void
    {
        $context = $this->createContext('AppointmentConflict');

        $equipment = $this->createEquipment(
            $context,
            'APPOINTMENTCONFLICT'
        );

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDays(2)
            ->setTime(10, 0, 0);

        $this->bookEquipment(
            $context,
            $equipment,
            'MAINTAPPOINTMENT',
            $start
        );

        $response = $this->actingAs($context['user'])
            ->postJson(
                '/api/equipment-maintenances',
                $this->maintenancePayload(
                    $equipment,
                    $start,
                    $start->addHour()
                )
            );

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['start_at']);
    }

    public function test_maintenance_can_be_updated_completed_and_equipment_reactivated(): void
    {
        $context = $this->createContext('Lifecycle');

        $equipment = $this->createEquipment(
            $context,
            'LIFECYCLE'
        );

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDays(4)
            ->setTime(10, 0, 0);

        $end = $start->addHour();

        $createResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/equipment-maintenances',
                $this->maintenancePayload(
                    $equipment,
                    $start,
                    $end
                )
            );

        $createResponse->assertCreated();

        $maintenanceId = (int) $createResponse->json('maintenance.id');

        $updatedStart = $start->addHour();
        $updatedEnd = $updatedStart->addHour();

        $this->actingAs($context['user'])
            ->putJson(
                '/api/equipment-maintenances/' . $maintenanceId,
                [
                    'title' => 'Manutenzione aggiornata',
                    'description' => 'Descrizione aggiornata.',
                    'start_at' => $updatedStart->format('Y-m-d H:i:s'),
                    'end_at' => $updatedEnd->format('Y-m-d H:i:s'),
                    'technician_name' => 'Tecnico Aggiornato',
                    'vendor_name' => 'Fornitore Aggiornato',
                    'cost' => 150,
                ]
            )
            ->assertOk()
            ->assertJsonPath(
                'maintenance.title',
                'Manutenzione aggiornata'
            );

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/equipment-maintenances/' . $maintenanceId . '/status',
                ['status' => 'in_progress']
            )
            ->assertOk()
            ->assertJsonPath('maintenance.status', 'in_progress');

        $this->assertDatabaseHas('equipments', [
            'id' => $equipment->id,
            'status' => 'maintenance',
        ]);

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/equipment-maintenances/' . $maintenanceId . '/status',
                ['status' => 'completed']
            )
            ->assertOk()
            ->assertJsonPath('maintenance.status', 'completed');

        $this->assertDatabaseHas('equipment_maintenances', [
            'id' => $maintenanceId,
            'status' => 'completed',
        ]);

        // Completion preserves the equipment status until an explicit check.
        $this->assertDatabaseHas('equipments', [
            'id' => $equipment->id,
            'status' => 'maintenance',
        ]);

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/equipments/' . $equipment->id . '/status',
                ['status' => 'operational']
            )
            ->assertOk()
            ->assertJsonPath('equipment.status', 'operational');
    }

    public function test_preventive_maintenance_requires_an_end_date(): void
    {
        $context = $this->createContext('MissingEnd');
        $equipment = $this->createEquipment($context, 'MISSINGEND');

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDays(2)
            ->setTime(10, 0, 0);

        $this->actingAs($context['user'])
            ->postJson('/api/equipment-maintenances', [
                'equipment_id' => $equipment->id,
                'type' => 'preventive',
                'title' => 'Manutenzione senza fine',
                'start_at' => $start->format('Y-m-d H:i:s'),
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['end_at']);
    }

    public function test_maintenance_records_are_isolated_between_tenants(): void
    {
        $context = $this->createContext('TenantAlpha');
        $otherContext = $this->createContext('TenantBeta');

        $equipment = $this->createEquipment(
            $otherContext,
            'FOREIGNMAINT'
        );

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDays(2)
            ->setTime(10, 0, 0);

        $response = $this->actingAs($otherContext['user'])
            ->postJson(
                '/api/equipment-maintenances',
                $this->maintenancePayload(
                    $equipment,
                    $start,
                    $start->addHour()
                )
            );

        $response->assertCreated();

        $maintenanceId = (int) $response->json('maintenance.id');

        $this->actingAs($context['user'])
            ->getJson('/api/equipment-maintenances')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->actingAs($context['user'])
            ->getJson(
                '/api/equipment-maintenances/' . $maintenanceId
            )
            ->assertNotFound();
    }

    public function test_retired_equipment_cannot_receive_maintenance(): void
    {
        $context = $this->createContext('Retired');

        $equipment = $this->createEquipment(
            $context,
            'RETIRED',
            'retired'
        );

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDays(2)
            ->setTime(10, 0, 0);

        $this->actingAs($context['user'])
            ->postJson(
                '/api/equipment-maintenances',
                $this->maintenancePayload(
                    $equipment,
                    $start,
                    $start->addHour()
                )
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['equipment_id']);
    }
}