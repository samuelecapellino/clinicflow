<?php

namespace Tests\Feature;

use App\Models\Notification;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class NotificationApiTest extends TestCase
{
    use RefreshDatabase;

    private const PERMISSIONS = [
        'notifications.view',
        'notifications.manage',
    ];

    private function createContext(
        string $suffix,
        ?array $permissions = null
    ): array {
        $slug = Str::slug($suffix);

        $tenant = Tenant::create([
            'name' => 'Notification Studio '.$suffix,
            'slug' => 'notification-studio-'.$slug,
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => 'Notification Owner '.$suffix,
            'slug' => 'notification-owner-'.$slug,
            'scope' => 'tenant',
            'description' => 'Notification API test role.',
        ]);

        $user = User::create([
            'name' => 'Notification Owner '.$suffix,
            'email' => $slug.'@notification-test.example',
            'password' => 'ClinicFlow-Test-2027!',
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
            $this->grantPermission($role, $permissionSlug);
        }

        return [
            'tenant' => $tenant,
            'role' => $role,
            'user' => $user,
            'membership' => $membership,
        ];
    }

    private function grantPermission(
        Role $role,
        string $permissionSlug
    ): void {
        $permission = Permission::firstOrCreate(
            ['slug' => $permissionSlug],
            [
                'name' => Str::headline($permissionSlug),
                'scope' => 'tenant',
                'description' => 'Notification API test permission.',
            ]
        );

        DB::table('role_permissions')->insertOrIgnore([
            'role_id' => $role->id,
            'permission_id' => $permission->id,
            'created_at' => now(),
        ]);
    }

    private function createMember(
        array $context,
        string $suffix,
        string $status = 'active',
        ?Role $role = null
    ): array {
        $slug = Str::slug($suffix).'-'.Str::lower(Str::random(6));

        $user = User::create([
            'name' => 'Notification Member '.$suffix,
            'email' => $slug.'@notification-test.example',
            'password' => 'ClinicFlow-Test-2027!',
        ]);

        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();

        $membership = TenantUser::create([
            'tenant_id' => $context['tenant']->id,
            'user_id' => $user->id,
            'role_id' => ($role ?? $context['role'])->id,
            'first_name' => 'Notification',
            'last_name' => $suffix,
            'status' => $status,
            'joined_at' => now(),
        ]);

        return [
            'user' => $user,
            'membership' => $membership,
        ];
    }

    private function createNotification(
        array $context,
        int $userId,
        array $attributes = []
    ): Notification {
        return Notification::create(array_merge([
            'tenant_id' => $context['tenant']->id,
            'user_id' => $userId,
            'type' => 'appointment',
            'event_key' => null,
            'title' => 'Promemoria appuntamento',
            'message' => 'Hai un appuntamento in programma.',
            'data' => ['source' => 'test'],
            'read_at' => null,
            'expires_at' => null,
        ], $attributes));
    }

    public function test_user_can_list_only_own_unexpired_notifications_with_filters(): void
    {
        $context = $this->createContext('ListNotifications');
        $otherTenant = $this->createContext('ForeignNotifications');

        $otherMember = $this->createMember(
            $context,
            'OtherMember'
        );

        $ownUnread = $this->createNotification(
            $context,
            $context['user']->id,
            [
                'title' => 'Visita odontoiatrica',
                'message' => 'Promemoria visita di domani.',
            ]
        );

        $this->createNotification(
            $context,
            $context['user']->id,
            [
                'title' => 'Visita già effettuata',
                'read_at' => now(),
            ]
        );

        $this->createNotification(
            $context,
            $context['user']->id,
            [
                'type' => 'payment',
                'title' => 'Pagamento ricevuto',
                'message' => 'Pagamento registrato.',
            ]
        );

        $this->createNotification(
            $context,
            $otherMember['user']->id,
            [
                'title' => 'Notifica di un altro utente',
            ]
        );

        $this->createNotification(
            $otherTenant,
            $otherTenant['user']->id,
            [
                'title' => 'Notifica di un altro studio',
            ]
        );

        $this->createNotification(
            $context,
            $context['user']->id,
            [
                'title' => 'Notifica scaduta',
                'expires_at' => now()->subDay(),
            ]
        );

        $this->actingAs($context['user'])
            ->getJson(
                '/api/notifications?status=unread&type=appointment&search=visita'
            )
            ->assertOk()
            ->assertJsonPath('total', 1)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $ownUnread->id);

        $this->actingAs($context['user'])
            ->getJson('/api/notifications?per_page=2')
            ->assertOk()
            ->assertJsonPath('total', 3)
            ->assertJsonCount(2, 'data');
    }

    public function test_user_can_count_mark_as_read_and_restore_notifications(): void
    {
        $context = $this->createContext('ReadNotifications');

        $notification = $this->createNotification(
            $context,
            $context['user']->id
        );

        $this->createNotification(
            $context,
            $context['user']->id,
            ['title' => 'Seconda notifica']
        );

        $this->createNotification(
            $context,
            $context['user']->id,
            [
                'title' => 'Notifica scaduta',
                'expires_at' => now()->subDay(),
            ]
        );

        $this->actingAs($context['user'])
            ->getJson('/api/notifications/unread-count')
            ->assertOk()
            ->assertJsonPath('unread_count', 2);

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/notifications/'.$notification->id.'/read'
            )
            ->assertOk()
            ->assertJsonPath(
                'message',
                'Notifica segnata come letta.'
            );

        $this->assertNotNull(
            $notification->fresh()->read_at
        );

        $this->actingAs($context['user'])
            ->getJson('/api/notifications/unread-count')
            ->assertOk()
            ->assertJsonPath('unread_count', 1);

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/notifications/'.$notification->id.'/unread'
            )
            ->assertOk()
            ->assertJsonPath(
                'message',
                'Notifica segnata come non letta.'
            );

        $this->assertNull(
            $notification->fresh()->read_at
        );

        $this->actingAs($context['user'])
            ->getJson('/api/notifications/unread-count')
            ->assertOk()
            ->assertJsonPath('unread_count', 2);
    }

    public function test_user_can_mark_all_own_unexpired_notifications_as_read(): void
    {
        $context = $this->createContext('ReadAllNotifications');

        $first = $this->createNotification(
            $context,
            $context['user']->id
        );

        $second = $this->createNotification(
            $context,
            $context['user']->id,
            ['title' => 'Seconda notifica']
        );

        $alreadyRead = $this->createNotification(
            $context,
            $context['user']->id,
            [
                'title' => 'Notifica già letta',
                'read_at' => now()->subHour(),
            ]
        );

        $expired = $this->createNotification(
            $context,
            $context['user']->id,
            [
                'title' => 'Notifica scaduta',
                'expires_at' => now()->subDay(),
            ]
        );

        $otherMember = $this->createMember(
            $context,
            'OtherReadAllMember'
        );

        $otherUserNotification = $this->createNotification(
            $context,
            $otherMember['user']->id
        );

        $this->actingAs($context['user'])
            ->patchJson('/api/notifications/read-all')
            ->assertOk()
            ->assertJsonPath('updated_count', 2);

        $this->assertNotNull($first->fresh()->read_at);
        $this->assertNotNull($second->fresh()->read_at);

        $this->assertNotNull($alreadyRead->fresh()->read_at);
        $this->assertNull($expired->fresh()->read_at);
        $this->assertNull($otherUserNotification->fresh()->read_at);
    }

    public function test_user_cannot_access_or_delete_another_users_notification(): void
    {
        $context = $this->createContext('DeleteNotifications');

        $otherMember = $this->createMember(
            $context,
            'NotificationOwner'
        );

        $ownNotification = $this->createNotification(
            $context,
            $context['user']->id
        );

        $otherNotification = $this->createNotification(
            $context,
            $otherMember['user']->id
        );

        $this->actingAs($context['user'])
            ->deleteJson(
                '/api/notifications/'.$otherNotification->id
            )
            ->assertNotFound();

        $this->assertDatabaseHas('notifications', [
            'id' => $otherNotification->id,
            'user_id' => $otherMember['user']->id,
        ]);

        $this->actingAs($context['user'])
            ->deleteJson(
                '/api/notifications/'.$ownNotification->id
            )
            ->assertOk()
            ->assertJsonPath(
                'message',
                'Notifica eliminata correttamente.'
            );

        $this->assertDatabaseMissing('notifications', [
            'id' => $ownNotification->id,
        ]);
    }

    public function test_notification_routes_enforce_view_and_manage_permissions(): void
    {
        $viewOnly = $this->createContext(
            'NotificationViewOnly',
            ['notifications.view']
        );

        $manageOnly = $this->createContext(
            'NotificationManageOnly',
            ['notifications.manage']
        );

        $this->actingAs($viewOnly['user'])
            ->getJson('/api/notifications')
            ->assertOk();

        $this->actingAs($viewOnly['user'])
            ->patchJson('/api/notifications/read-all')
            ->assertForbidden();

        $this->actingAs($manageOnly['user'])
            ->getJson('/api/notifications')
            ->assertForbidden();

        $this->actingAs($manageOnly['user'])
            ->patchJson('/api/notifications/read-all')
            ->assertOk()
            ->assertJsonPath('updated_count', 0);
    }

    public function test_notification_service_targets_active_members_and_prevents_duplicates(): void
    {
        $context = $this->createContext(
            'NotificationRecipients',
            ['notifications.view']
        );

        $activeRecipient = $this->createMember(
            $context,
            'ActiveRecipient'
        );

        $this->createMember(
            $context,
            'SuspendedRecipient',
            'suspended'
        );

        $unprivilegedRole = Role::create([
            'name' => 'Notification Unprivileged',
            'slug' => 'notification-unprivileged-'.Str::lower(Str::random(8)),
            'scope' => 'tenant',
            'description' => 'Role without notification permissions.',
        ]);

        $unprivilegedMember = $this->createMember(
            $context,
            'UnprivilegedRecipient',
            'active',
            $unprivilegedRole
        );

        $service = app(NotificationService::class);

        $payload = [
            'type' => 'system',
            'title' => 'Aggiornamento dello studio',
            'message' => 'È stato registrato un nuovo aggiornamento.',
            'data' => ['event' => 'test'],
        ];

        $firstInsert = $service->notifyByPermission(
            (int) $context['tenant']->id,
            'notifications.view',
            $payload,
            'notification-test-event-001',
            (int) $context['user']->id
        );

        $secondInsert = $service->notifyByPermission(
            (int) $context['tenant']->id,
            'notifications.view',
            $payload,
            'notification-test-event-001',
            (int) $context['user']->id
        );

        $this->assertSame(1, $firstInsert);
        $this->assertSame(0, $secondInsert);

        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $activeRecipient['user']->id,
            'event_key' => 'notification-test-event-001',
            'title' => 'Aggiornamento dello studio',
        ]);

        $this->assertDatabaseMissing('notifications', [
            'user_id' => $context['user']->id,
            'event_key' => 'notification-test-event-001',
        ]);

        $this->assertDatabaseMissing('notifications', [
            'user_id' => $unprivilegedMember['user']->id,
            'event_key' => 'notification-test-event-001',
        ]);

        $this->assertDatabaseCount('notifications', 1);
    }
}
