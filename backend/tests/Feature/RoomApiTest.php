<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\Dentist;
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

class RoomApiTest extends TestCase
{
    use RefreshDatabase;

    private const ROOM_PERMISSIONS = [
        'rooms.view',
        'rooms.create',
        'rooms.update',
        'rooms.status.update',
    ];

    private function createContext(
        string $suffix,
        ?array $permissions = null
    ): array {
        $slug = Str::slug($suffix);

        $tenant = Tenant::create([
            'name' => 'Room Studio ' . $suffix,
            'slug' => 'room-studio-' . $slug,
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => 'Room Owner ' . $suffix,
            'slug' => 'room-owner-' . $slug,
            'scope' => 'tenant',
            'description' => 'Room API test role.',
        ]);

        $user = User::create([
            'name' => 'Owner ' . $suffix,
            'email' => $slug . '@room-test.example',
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

        foreach ($permissions ?? self::ROOM_PERMISSIONS as $permissionSlug) {
            $permission = Permission::firstOrCreate(
                ['slug' => $permissionSlug],
                [
                    'name' => Str::headline($permissionSlug),
                    'scope' => 'tenant',
                    'description' => 'Room API test permission.',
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
        string $suffix,
        array $attributes = []
    ): Room {
        return Room::create(array_merge([
            'tenant_id' => $context['tenant']->id,
            'name' => 'Sala ' . $suffix,
            'code' => 'ROOM-' . strtoupper($suffix),
            'type' => 'Dental chair',
            'floor' => 'Piano terra',
            'description' => 'Sala odontoiatrica di test.',
            'capacity' => 1,
            'is_active' => true,
        ], $attributes));
    }

    /**
     * Owner can view the room directory and filter its results.
     */
    public function test_owner_can_view_and_filter_room_directory(): void
    {
        $context = $this->createContext('Directory');

        $this->createRoom($context, 'Alpha');
        $this->createRoom($context, 'Beta', [
            'is_active' => false,
        ]);

        $this->actingAs($context['user'])
            ->getJson('/api/rooms')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->actingAs($context['user'])
            ->getJson('/api/rooms?search=Alpha')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonFragment([
                'code' => 'ROOM-ALPHA',
            ]);

        $this->actingAs($context['user'])
            ->getJson('/api/rooms?status=active')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->actingAs($context['user'])
            ->getJson('/api/rooms?status=inactive')
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    /**
     * Owner can create a room with valid data.
     */
    public function test_owner_can_create_room(): void
    {
        $context = $this->createContext('Create');

        $this->actingAs($context['user'])
            ->postJson('/api/rooms', [
                'name' => 'Sala Chirurgia',
                'code' => 'CHIR-01',
                'type' => 'Chirurgia',
                'floor' => 'Primo piano',
                'description' => 'Sala dedicata agli interventi.',
                'capacity' => 2,
            ])
            ->assertCreated()
            ->assertJsonPath('message', 'Sala creata correttamente.')
            ->assertJsonPath('room.name', 'Sala Chirurgia')
            ->assertJsonPath('room.code', 'CHIR-01')
            ->assertJsonPath('room.tenant_id', $context['tenant']->id)
            ->assertJsonPath('room.is_active', true);

        $this->assertDatabaseHas('rooms', [
            'tenant_id' => $context['tenant']->id,
            'code' => 'CHIR-01',
            'name' => 'Sala Chirurgia',
            'is_active' => true,
        ]);
    }

    /**
     * Room creation validates required fields and tenant-unique codes.
     */
    public function test_room_creation_validates_required_fields_and_unique_code(): void
    {
        $context = $this->createContext('Validation');

        $this->actingAs($context['user'])
            ->postJson('/api/rooms', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'name',
                'code',
                'capacity',
            ]);

        $this->createRoom($context, 'Existing');

        $this->actingAs($context['user'])
            ->postJson('/api/rooms', [
                'name' => 'Sala duplicata',
                'code' => 'ROOM-EXISTING',
                'capacity' => 1,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code']);
    }

    /**
     * Owner can view and update a room belonging to the active tenant.
     */
    public function test_owner_can_view_and_update_room(): void
    {
        $context = $this->createContext('Update');

        $room = $this->createRoom($context, 'Update');

        $this->actingAs($context['user'])
            ->getJson('/api/rooms/' . $room->id)
            ->assertOk()
            ->assertJsonPath('room.id', $room->id)
            ->assertJsonPath('room.name', $room->name);

        $this->actingAs($context['user'])
            ->putJson('/api/rooms/' . $room->id, [
                'name' => 'Sala Radiologia',
                'code' => 'RAD-01',
                'type' => 'Radiologia',
                'floor' => 'Primo piano',
                'description' => 'Sala aggiornata.',
                'capacity' => 2,
            ])
            ->assertOk()
            ->assertJsonPath('message', 'Sala aggiornata correttamente.')
            ->assertJsonPath('room.name', 'Sala Radiologia')
            ->assertJsonPath('room.code', 'RAD-01');

        $this->assertDatabaseHas('rooms', [
            'id' => $room->id,
            'tenant_id' => $context['tenant']->id,
            'name' => 'Sala Radiologia',
            'code' => 'RAD-01',
            'capacity' => 2,
        ]);
    }

    /**
     * Owner can deactivate and reactivate a room.
     */
    public function test_owner_can_deactivate_and_reactivate_room(): void
    {
        $context = $this->createContext('Status');

        $room = $this->createRoom($context, 'Status');

        $this->actingAs($context['user'])
            ->patchJson('/api/rooms/' . $room->id . '/status', [
                'is_active' => false,
            ])
            ->assertOk()
            ->assertJsonPath('message', 'Sala disattivata correttamente.')
            ->assertJsonPath('room.is_active', false);

        $this->assertDatabaseHas('rooms', [
            'id' => $room->id,
            'is_active' => false,
        ]);

        $this->actingAs($context['user'])
            ->patchJson('/api/rooms/' . $room->id . '/status', [
                'is_active' => true,
            ])
            ->assertOk()
            ->assertJsonPath('message', 'Sala riattivata correttamente.')
            ->assertJsonPath('room.is_active', true);
    }

    /**
     * A room with an upcoming operational appointment cannot be deactivated.
     */
    public function test_room_with_upcoming_appointment_cannot_be_deactivated(): void
    {
        $context = $this->createContext('Upcoming');

        $room = $this->createRoom($context, 'Upcoming');

        $patient = Patient::create([
            'tenant_id' => $context['tenant']->id,
            'patient_number' => 'PAT-UPCOMING',
            'first_name' => 'Mario',
            'last_name' => 'Rossi',
            'is_active' => true,
        ]);

        $dentist = Dentist::create([
            'tenant_id' => $context['tenant']->id,
            'tenant_user_id' => $context['membership']->id,
            'specialization' => 'Odontoiatria generale',
            'calendar_color' => '#8B5CF6',
            'is_active' => true,
        ]);

        $start = CarbonImmutable::now('Europe/Madrid')
            ->addDay()
            ->setTime(10, 0);

        Appointment::create([
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'dentist_id' => $dentist->id,
            'room_id' => $room->id,
            'start_at' => $start->utc()->toDateTimeString(),
            'end_at' => $start->addHour()->utc()->toDateTimeString(),
            'status' => 'confirmed',
            'title' => 'Visita di controllo',
            'created_by' => $context['user']->id,
        ]);

        $this->actingAs($context['user'])
            ->patchJson('/api/rooms/' . $room->id . '/status', [
                'is_active' => false,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['is_active']);

        $this->assertDatabaseHas('rooms', [
            'id' => $room->id,
            'is_active' => true,
        ]);
    }

    /**
     * Room endpoints never expose another tenant's rooms.
     */
    public function test_room_directory_and_details_are_scoped_to_active_tenant(): void
    {
        $firstContext = $this->createContext('FirstTenant');
        $secondContext = $this->createContext('SecondTenant');

        $otherRoom = $this->createRoom($secondContext, 'Private');

        $this->actingAs($firstContext['user'])
            ->getJson('/api/rooms')
            ->assertOk()
            ->assertJsonMissing([
                'code' => $otherRoom->code,
            ]);

        $this->actingAs($firstContext['user'])
            ->getJson('/api/rooms/' . $otherRoom->id)
            ->assertNotFound();

        $this->actingAs($firstContext['user'])
            ->putJson('/api/rooms/' . $otherRoom->id, [
                'name' => 'Sala modificata',
                'code' => 'MOD-01',
                'capacity' => 1,
            ])
            ->assertNotFound();
    }

    /**
     * Users without the relevant room permission are forbidden.
     */
    public function test_user_without_room_view_permission_is_forbidden(): void
    {
        $context = $this->createContext(
            'NoPermission',
            []
        );

        $this->actingAs($context['user'])
            ->getJson('/api/rooms')
            ->assertForbidden();
    }

    /**
     * Users cannot create rooms without the create permission.
     */
    public function test_user_without_room_create_permission_is_forbidden(): void
    {
        $context = $this->createContext(
            'NoCreatePermission',
            ['rooms.view']
        );

        $this->actingAs($context['user'])
            ->postJson('/api/rooms', [
                'name' => 'Sala non autorizzata',
                'code' => 'NO-AUTH-01',
                'capacity' => 1,
            ])
            ->assertForbidden();
    }
}
