<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\Dentist;
use App\Models\Equipment;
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

class EquipmentApiTest extends TestCase
{
    use RefreshDatabase;

    private const PERMISSIONS = [
        'equipment.view',
        'equipment.create',
        'equipment.update',
        'equipment.status.update',
    ];

    private function createContext(
        string $suffix,
        ?array $permissions = null
    ): array {
        $slug = Str::slug($suffix);

        $tenant = Tenant::create([
            'name' => 'Equipment Studio ' . $suffix,
            'slug' => 'equipment-studio-' . $slug,
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => 'Equipment Owner ' . $suffix,
            'slug' => 'equipment-owner-' . $slug,
            'scope' => 'tenant',
            'description' => 'Equipment API test role.',
        ]);

        $user = User::create([
            'name' => 'Owner ' . $suffix,
            'email' => $slug . '@equipment-test.example',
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
                    'description' => 'Equipment API test permission.',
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
        ?int $roomId,
        string $suffix,
        string $status = 'operational'
    ): Equipment {
        return Equipment::create([
            'tenant_id' => $context['tenant']->id,
            'room_id' => $roomId,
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

    private function equipmentPayload(
        string $suffix,
        ?int $roomId
    ): array {
        return [
            'code' => 'EQ-' . strtoupper($suffix),
            'name' => 'Attrezzatura ' . $suffix,
            'category' => 'Diagnostica',
            'room_id' => $roomId,
            'brand' => 'ClinicFlow Test',
            'model' => 'Model X',
            'serial_number' => 'SN-' . strtoupper($suffix),
            'description' => 'Attrezzatura di test.',
            'purchase_date' => '2026-12-01',
            'warranty_until' => '2028-12-01',
        ];
    }

    /**
     * Create a future appointment using the specified equipment.
     */
    private function bookEquipment(
        array $context,
        Equipment $equipment,
        string $suffix
    ): void {
        $tenant = $context['tenant'];
        $membership = $context['membership'];

        $roomId = $equipment->room_id
            ? (int) $equipment->room_id
            : $this->createRoom($context, $suffix)->id;

        $patient = Patient::create([
            'tenant_id' => $tenant->id,
            'patient_number' => 'PAT-' . strtoupper($suffix),
            'first_name' => 'Patient',
            'last_name' => $suffix,
            'is_active' => true,
        ]);

        $dentist = Dentist::create([
            'tenant_id' => $tenant->id,
            'tenant_user_id' => $membership->id,
            'specialization' => 'Odontoiatria generale',
            'calendar_color' => '#8B5CF6',
            'is_active' => true,
        ]);

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDay()
            ->setTime(10, 0, 0);

        $end = $start->addHour();

        $appointment = Appointment::create([
            'tenant_id' => $tenant->id,
            'patient_id' => $patient->id,
            'dentist_id' => $dentist->id,
            'room_id' => $roomId,
            'start_at' => $start->utc()->toDateTimeString(),
            'end_at' => $end->utc()->toDateTimeString(),
            'status' => 'scheduled',
            'title' => 'Appuntamento attrezzatura test',
            'created_by' => $context['user']->id,
        ]);

        DB::table('appointment_equipment')->insert([
            'tenant_id' => $tenant->id,
            'appointment_id' => $appointment->id,
            'equipment_id' => $equipment->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function test_owner_can_view_and_filter_equipment_directory(): void
    {
        $context = $this->createContext('Directory');

        $room = $this->createRoom($context, 'Directory');

        $this->createEquipment(
            $context,
            $room->id,
            'SCALER'
        );

        $this->createEquipment(
            $context,
            null,
            'XRAY',
            'retired'
        );

        $this->actingAs($context['user'])
            ->getJson('/api/equipments')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->actingAs($context['user'])
            ->getJson('/api/equipments?search=SCALER')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonFragment([
                'code' => 'EQ-SCALER',
            ]);

        $this->actingAs($context['user'])
            ->getJson('/api/equipments?status=retired')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->actingAs($context['user'])
            ->getJson('/api/equipments?category=Diagnostica')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->actingAs($context['user'])
            ->getJson('/api/equipments?room_id=' . $room->id)
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_owner_can_create_equipment_and_duplicate_code_is_rejected(): void
    {
        $context = $this->createContext('Create');
        $room = $this->createRoom($context, 'Create');

        $this->actingAs($context['user'])
            ->postJson('/api/equipments', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'code',
                'name',
                'category',
            ]);

        $payload = $this->equipmentPayload('CREATE', $room->id);

        $response = $this->actingAs($context['user'])
            ->postJson('/api/equipments', $payload);

        $response->assertCreated()
            ->assertJsonPath(
                'message',
                'Attrezzatura registrata correttamente.'
            )
            ->assertJsonPath('equipment.code', 'EQ-CREATE')
            ->assertJsonPath('equipment.status', 'operational')
            ->assertJsonPath('equipment.room.id', $room->id);

        $this->assertDatabaseHas('equipments', [
            'tenant_id' => $context['tenant']->id,
            'code' => 'EQ-CREATE',
            'status' => 'operational',
        ]);

        $this->actingAs($context['user'])
            ->postJson('/api/equipments', $payload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code']);
    }

    public function test_owner_can_view_and_update_equipment(): void
    {
        $context = $this->createContext('Update');
        $room = $this->createRoom($context, 'Update');

        $equipment = $this->createEquipment(
            $context,
            $room->id,
            'UPDATE'
        );

        $this->actingAs($context['user'])
            ->getJson('/api/equipments/' . $equipment->id)
            ->assertOk()
            ->assertJsonPath('equipment.id', $equipment->id)
            ->assertJsonPath('equipment.name', $equipment->name);

        $payload = $this->equipmentPayload(
            'UPDATED',
            $room->id
        );

        $this->actingAs($context['user'])
            ->putJson(
                '/api/equipments/' . $equipment->id,
                $payload
            )
            ->assertOk()
            ->assertJsonPath(
                'message',
                'Attrezzatura aggiornata correttamente.'
            )
            ->assertJsonPath('equipment.code', 'EQ-UPDATED')
            ->assertJsonPath(
                'equipment.name',
                'Attrezzatura UPDATED'
            );

        $this->assertDatabaseHas('equipments', [
            'id' => $equipment->id,
            'tenant_id' => $context['tenant']->id,
            'code' => 'EQ-UPDATED',
        ]);
    }

    public function test_equipment_status_can_be_changed_but_retired_equipment_cannot_be_reactivated(): void
    {
        $context = $this->createContext('Status');

        $equipment = $this->createEquipment(
            $context,
            null,
            'STATUS'
        );

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/equipments/' . $equipment->id . '/status',
                ['status' => 'out_of_service']
            )
            ->assertOk()
            ->assertJsonPath(
                'equipment.status',
                'out_of_service'
            );

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/equipments/' . $equipment->id . '/status',
                ['status' => 'operational']
            )
            ->assertOk()
            ->assertJsonPath(
                'equipment.status',
                'operational'
            );

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/equipments/' . $equipment->id . '/status',
                ['status' => 'retired']
            )
            ->assertOk()
            ->assertJsonPath(
                'equipment.status',
                'retired'
            );

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/equipments/' . $equipment->id . '/status',
                ['status' => 'operational']
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);
    }

    public function test_equipment_cannot_be_moved_or_disabled_with_upcoming_appointments(): void
    {
        $context = $this->createContext('Upcoming');
        $room = $this->createRoom($context, 'Upcoming');
        $otherRoom = $this->createRoom($context, 'Other');

        $equipment = $this->createEquipment(
            $context,
            $room->id,
            'UPCOMING'
        );

        $this->bookEquipment(
            $context,
            $equipment,
            'UPCOMING'
        );

        $this->actingAs($context['user'])
            ->putJson(
                '/api/equipments/' . $equipment->id,
                $this->equipmentPayload(
                    'UPCOMING',
                    $otherRoom->id
                )
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['room_id']);

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/equipments/' . $equipment->id . '/status',
                ['status' => 'out_of_service']
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);
    }

    public function test_equipment_is_isolated_between_tenants_and_permissions_are_enforced(): void
    {
        $context = $this->createContext('TenantAlpha');
        $otherContext = $this->createContext('TenantBeta');

        $otherEquipment = $this->createEquipment(
            $otherContext,
            null,
            'FOREIGN'
        );

        $this->actingAs($context['user'])
            ->getJson('/api/equipments/' . $otherEquipment->id)
            ->assertNotFound();

        $this->actingAs($context['user'])
            ->putJson(
                '/api/equipments/' . $otherEquipment->id,
                $this->equipmentPayload('FOREIGN-EDIT', null)
            )
            ->assertNotFound();

        $restricted = $this->createContext(
            'NoPermission',
            permissions: []
        );

        $this->actingAs($restricted['user'])
            ->getJson('/api/equipments')
            ->assertForbidden();
    }
}
