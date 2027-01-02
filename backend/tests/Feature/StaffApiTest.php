<?php

namespace Tests\Feature;

use App\Mail\StaffInvitationMail;
use App\Models\Dentist;
use App\Models\Permission;
use App\Models\Role;
use App\Models\StaffInvitation;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use App\Services\StaffService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tests\TestCase;

class StaffApiTest extends TestCase
{
    use RefreshDatabase;

    private const STAFF_PERMISSIONS = [
        'staff.view',
        'staff.manage',
        'staff.status.update',
        'staff.invite',
        'staff.invitations.view',
        'staff.invitations.revoke',
    ];

    /**
     * Create a tenant, an authenticated user and its membership.
     */
    private function createContext(
        string $suffix,
        string $roleSlug = 'owner',
        ?array $permissionSlugs = null
    ): array {
        $slug = Str::slug($suffix);

        $tenant = Tenant::create([
            'name' => 'Staff Studio '.$suffix,
            'slug' => 'staff-studio-'.$slug,
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = $this->role($roleSlug);

        $user = User::create([
            'name' => ucfirst($roleSlug).' '.$suffix,
            'email' => $slug.'-owner@staff-test.example',
            'password' => 'ClinicFlow-Test-2026!',
        ]);

        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();

        $membership = TenantUser::create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'role_id' => $role->id,
            'first_name' => ucfirst($roleSlug),
            'last_name' => $suffix,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        foreach (
            $permissionSlugs ?? self::STAFF_PERMISSIONS as $permissionSlug
        ) {
            $this->grantPermission($role, $permissionSlug);
        }

        // Ensure all assignable roles are available to the roles endpoint.
        foreach ([
            'admin',
            'dentist',
            'hygienist',
            'assistant',
            'receptionist',
            'accountant',
        ] as $assignableRole) {
            $this->role($assignableRole);
        }

        return [
            'tenant' => $tenant,
            'role' => $role,
            'user' => $user,
            'membership' => $membership,
        ];
    }

    /**
     * Retrieve or create a tenant role.
     */
    private function role(string $slug): Role
    {
        return Role::firstOrCreate(
            ['slug' => $slug],
            [
                'name' => Str::headline($slug),
                'scope' => 'tenant',
                'description' => 'Role used by staff API tests.',
            ]
        );
    }

    /**
     * Assign a permission to a role.
     */
    private function grantPermission(
        Role $role,
        string $permissionSlug
    ): void {
        $permission = Permission::firstOrCreate(
            ['slug' => $permissionSlug],
            [
                'name' => Str::headline($permissionSlug),
                'scope' => 'tenant',
                'description' => 'Staff API test permission.',
            ]
        );

        DB::table('role_permissions')->insertOrIgnore([
            'role_id' => $role->id,
            'permission_id' => $permission->id,
            'created_at' => now(),
        ]);
    }

    /**
     * Create an active tenant member with staff.view permission.
     *
     * Used to verify that notifications are delivered to authorized
     * members other than the user who triggered the event.
     */
    private function createNotificationRecipient(
        array $context,
        string $suffix
    ): User {
        $slug = Str::slug($suffix);

        $role = Role::create([
            'name' => 'Notification Reader '.$suffix,
            'slug' => 'staff-notification-reader-'.$slug,
            'scope' => 'tenant',
            'description' => 'Staff notification integration test role.',
        ]);

        $user = User::create([
            'name' => 'Notification Reader '.$suffix,
            'email' => $slug.'@staff-test.example',
            'password' => 'ClinicFlow-Test-2027!',
        ]);

        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();

        TenantUser::create([
            'tenant_id' => $context['tenant']->id,
            'user_id' => $user->id,
            'role_id' => $role->id,
            'first_name' => 'Notification',
            'last_name' => $suffix,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        $this->grantPermission($role, 'staff.view');

        return $user;
    }

    /**
     * Create a staff member inside the supplied tenant.
     */
    private function createStaffMember(
        array $context,
        string $roleSlug = 'assistant',
        array $attributes = []
    ): array {
        $role = $this->role($roleSlug);

        $firstName = $attributes['first_name'] ?? 'Elena';
        $lastName = $attributes['last_name'] ?? 'Collaboratrice';

        $user = User::create([
            'name' => $firstName.' '.$lastName,
            'email' => $attributes['email']
                ?? Str::slug($firstName.'-'.$lastName.'-'.uniqid())
                    .'@staff-test.example',
            'password' => 'ClinicFlow-Test-2026!',
        ]);

        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();

        $membership = TenantUser::create([
            'tenant_id' => $context['tenant']->id,
            'user_id' => $user->id,
            'role_id' => $role->id,
            'first_name' => $firstName,
            'last_name' => $lastName,
            'phone' => $attributes['phone'] ?? null,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        $dentist = null;

        if (in_array($roleSlug, ['dentist', 'hygienist'], true)) {
            $dentist = Dentist::create([
                'tenant_id' => $context['tenant']->id,
                'tenant_user_id' => $membership->id,
                'professional_license_number' => $attributes['professional_license_number'] ?? null,
                'specialization' => $attributes['specialization'] ?? 'Odontoiatria generale',
                'biography' => $attributes['biography'] ?? null,
                'calendar_color' => $attributes['calendar_color'] ?? '#8B5CF6',
                'is_active' => true,
            ]);
        }

        return [
            'user' => $user,
            'role' => $role,
            'membership' => $membership,
            'dentist' => $dentist,
        ];
    }

    /**
     * Create an invitation directly through the service.
     *
     * This helper is useful for testing the acceptance endpoints,
     * because the plain token is deliberately never returned by the API.
     */
    private function createInvitation(
        array $context,
        string $roleSlug,
        string $email,
        array $attributes = []
    ): array {
        $role = $this->role($roleSlug);

        $data = array_merge([
            'first_name' => 'Marco',
            'last_name' => 'Invitato',
            'email' => $email,
            'phone' => '3331234567',
            'professional_license_number' => null,
            'specialization' => null,
            'biography' => null,
            'calendar_color' => '#8B5CF6',
        ], $attributes, [
            'role_id' => $role->id,
        ]);

        return app(StaffService::class)->createInvitation(
            $context['membership'],
            $context['user'],
            $data
        );
    }

    /**
     * Owner can view the staff directory and assignable roles.
     */
    public function test_owner_can_view_staff_directory_and_roles(): void
    {
        $context = $this->createContext('Directory');

        $staff = $this->createStaffMember(
            $context,
            'assistant',
            [
                'first_name' => 'Elena',
                'last_name' => 'Rossi',
                'email' => 'elena.rossi@staff-test.example',
            ]
        );

        $this->actingAs($context['user'])
            ->getJson('/api/staff')
            ->assertOk()
            ->assertJsonFragment([
                'email' => $staff['user']->email,
                'first_name' => 'Elena',
                'last_name' => 'Rossi',
            ]);

        $this->actingAs($context['user'])
            ->getJson('/api/staff/roles')
            ->assertOk()
            ->assertJsonFragment([
                'slug' => 'dentist',
            ])
            ->assertJsonFragment([
                'slug' => 'assistant',
            ]);
    }

    /**
     * The staff directory must not expose another tenant's members.
     */
    public function test_staff_directory_is_scoped_to_the_active_tenant(): void
    {
        $firstContext = $this->createContext('FirstTenant');
        $secondContext = $this->createContext('SecondTenant');

        $otherStaff = $this->createStaffMember(
            $secondContext,
            'assistant',
            [
                'email' => 'private.other@staff-test.example',
            ]
        );

        $this->actingAs($firstContext['user'])
            ->getJson('/api/staff')
            ->assertOk()
            ->assertJsonMissing([
                'email' => $otherStaff['user']->email,
            ]);

        $this->actingAs($firstContext['user'])
            ->getJson('/api/staff/'.$otherStaff['membership']->id)
            ->assertNotFound();
    }

    /**
     * Users without the staff.view permission cannot access the directory.
     */
    public function test_user_without_staff_view_permission_is_forbidden(): void
    {
        $context = $this->createContext(
            'NoStaffPermission',
            'assistant',
            []
        );

        $this->actingAs($context['user'])
            ->getJson('/api/staff')
            ->assertForbidden();
    }

    /**
     * Updating a collaborator can create their professional profile.
     */
    public function test_owner_can_update_staff_profile_and_professional_role(): void
    {
        $context = $this->createContext('UpdateProfile');

        $staff = $this->createStaffMember(
            $context,
            'assistant'
        );

        $dentistRole = $this->role('dentist');

        $this->actingAs($context['user'])
            ->putJson('/api/staff/'.$staff['membership']->id, [
                'first_name' => 'Giulia',
                'last_name' => 'Bianchi',
                'phone' => '3339876543',
                'role_id' => $dentistRole->id,
                'professional_license_number' => 'OD-2026-001',
                'specialization' => 'Ortodonzia',
                'biography' => 'Profilo professionale di test.',
                'calendar_color' => '#8B5CF6',
            ])
            ->assertOk()
            ->assertJsonPath('staff.first_name', 'Giulia')
            ->assertJsonPath('staff.last_name', 'Bianchi')
            ->assertJsonPath('staff.role.slug', 'dentist')
            ->assertJsonPath(
                'staff.professional_profile.specialization',
                'Ortodonzia'
            );

        $this->assertDatabaseHas('tenant_users', [
            'id' => $staff['membership']->id,
            'first_name' => 'Giulia',
            'last_name' => 'Bianchi',
            'phone' => '3339876543',
            'role_id' => $dentistRole->id,
        ]);

        $this->assertDatabaseHas('dentists', [
            'tenant_id' => $context['tenant']->id,
            'tenant_user_id' => $staff['membership']->id,
            'professional_license_number' => 'OD-2026-001',
            'specialization' => 'Ortodonzia',
            'calendar_color' => '#8B5CF6',
            'is_active' => true,
        ]);
    }

    /**
     * Changing a professional to a non-professional role deactivates
     * the professional record without deleting it.
     */
    public function test_changing_professional_role_deactivates_dentist_record(): void
    {
        $context = $this->createContext('RoleChange');

        $staff = $this->createStaffMember(
            $context,
            'dentist'
        );

        $dentistId = $staff['dentist']->id;
        $assistantRole = $this->role('assistant');

        $this->actingAs($context['user'])
            ->putJson('/api/staff/'.$staff['membership']->id, [
                'first_name' => 'Elena',
                'last_name' => 'Rossi',
                'role_id' => $assistantRole->id,
            ])
            ->assertOk()
            ->assertJsonPath('staff.role.slug', 'assistant');

        $this->assertDatabaseHas('dentists', [
            'id' => $dentistId,
            'tenant_user_id' => $staff['membership']->id,
            'is_active' => false,
        ]);
    }

    /**
     * Suspending and reactivating a professional preserves their record.
     */
    public function test_owner_can_suspend_and_reactivate_professional_staff(): void
    {
        $context = $this->createContext('StaffStatus');

        $staff = $this->createStaffMember(
            $context,
            'dentist'
        );

        $dentistId = $staff['dentist']->id;

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/staff/'.$staff['membership']->id.'/status',
                ['status' => 'suspended']
            )
            ->assertOk()
            ->assertJsonPath('staff.status', 'suspended')
            ->assertJsonPath(
                'staff.professional_profile.is_active',
                false
            );

        $this->assertDatabaseHas('tenant_users', [
            'id' => $staff['membership']->id,
            'status' => 'suspended',
        ]);

        $this->assertDatabaseHas('dentists', [
            'id' => $dentistId,
            'is_active' => false,
        ]);

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/staff/'.$staff['membership']->id.'/status',
                ['status' => 'active']
            )
            ->assertOk()
            ->assertJsonPath('staff.status', 'active')
            ->assertJsonPath(
                'staff.professional_profile.is_active',
                true
            );

        $this->assertDatabaseHas('tenant_users', [
            'id' => $staff['membership']->id,
            'status' => 'active',
        ]);

        $this->assertDatabaseHas('dentists', [
            'id' => $dentistId,
            'is_active' => true,
        ]);
    }

    /**
     * The owner cannot suspend or edit their own owner membership.
     */
    public function test_owner_cannot_suspend_or_edit_their_own_membership(): void
    {
        $context = $this->createContext('ProtectOwner');

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/staff/'.$context['membership']->id.'/status',
                ['status' => 'suspended']
            )
            ->assertUnprocessable();

        $this->actingAs($context['user'])
            ->putJson(
                '/api/staff/'.$context['membership']->id,
                [
                    'first_name' => 'Modified',
                    'last_name' => 'Owner',
                ]
            )
            ->assertUnprocessable();

        $this->assertDatabaseHas('tenant_users', [
            'id' => $context['membership']->id,
            'status' => 'active',
        ]);
    }

    /**
     * An admin cannot manage another admin.
     */
    public function test_admin_cannot_manage_another_admin(): void
    {
        $context = $this->createContext(
            'AdminActor',
            'admin'
        );

        $otherAdmin = $this->createStaffMember(
            $context,
            'admin'
        );

        $this->actingAs($context['user'])
            ->putJson(
                '/api/staff/'.$otherAdmin['membership']->id,
                [
                    'first_name' => 'Modified',
                    'last_name' => 'Admin',
                ]
            )
            ->assertForbidden();

        $this->assertDatabaseHas('tenant_users', [
            'id' => $otherAdmin['membership']->id,
            'first_name' => 'Elena',
        ]);
    }

    /**
     * Creating an invitation sends an email and stores only a token hash.
     */
    public function test_owner_can_create_invitation_and_token_is_not_exposed(): void
    {
        Mail::fake();

        $context = $this->createContext('CreateInvitation');

        $recipient = $this->createNotificationRecipient(
            $context,
            'CreateInvitationRecipient'
        );

        $dentistRole = $this->role('dentist');

        $response = $this->actingAs($context['user'])
            ->postJson('/api/staff/invitations', [
                'first_name' => 'Marco',
                'last_name' => 'Verdi',
                'email' => 'marco.verdi@staff-test.example',
                'phone' => '3331234567',
                'role_id' => $dentistRole->id,
                'professional_license_number' => 'OD-2026-002',
                'specialization' => 'Implantologia',
                'biography' => 'Profilo professionale di test.',
                'calendar_color' => '#8B5CF6',
            ])
            ->assertCreated()
            ->assertJsonPath(
                'invitation.email',
                'marco.verdi@staff-test.example'
            )
            ->assertJsonMissingPath('token')
            ->assertJsonMissingPath('invitation.token_hash');

        Mail::assertSent(StaffInvitationMail::class);

        $invitation = StaffInvitation::query()
            ->where('tenant_id', $context['tenant']->id)
            ->where('email', 'marco.verdi@staff-test.example')
            ->firstOrFail();

        $this->assertSame(64, strlen($invitation->token_hash));
        $this->assertNull($invitation->accepted_at);
        $this->assertNull($invitation->revoked_at);
        $this->assertSame(
            $context['user']->id,
            $invitation->created_by
        );

        $this->assertSame(
            $invitation->id,
            $response->json('invitation.id')
        );

        // The authorized recipient receives the invitation notification.
        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $recipient->id,
            'type' => 'staff',
            'event_key' => 'staff-invitation:'.$invitation->id.':created',
        ]);

        // The user who created the invitation is excluded.
        $this->assertDatabaseMissing('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event_key' => 'staff-invitation:'.$invitation->id.':created',
        ]);

        $this->assertDatabaseCount('notifications', 1);
    }

    /**
     * An active invitation cannot be duplicated for the same email
     * inside the same tenant.
     */
    public function test_duplicate_pending_invitation_is_rejected(): void
    {
        Mail::fake();

        $context = $this->createContext('DuplicateInvitation');

        $this->createInvitation(
            $context,
            'assistant',
            'duplicate@staff-test.example'
        );

        $assistantRole = $this->role('assistant');

        $this->actingAs($context['user'])
            ->postJson('/api/staff/invitations', [
                'first_name' => 'Another',
                'last_name' => 'Person',
                'email' => 'duplicate@staff-test.example',
                'role_id' => $assistantRole->id,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');

        $this->assertDatabaseCount('staff_invitations', 1);
        $this->assertDatabaseCount('notifications', 0);
    }

    /**
     * The owner can list and revoke a pending invitation.
     */
    public function test_owner_can_list_and_revoke_pending_invitation(): void
    {
        $context = $this->createContext('RevokeInvitation');

        $recipient = $this->createNotificationRecipient(
            $context,
            'RevokeInvitationRecipient'
        );

        $result = $this->createInvitation(
            $context,
            'assistant',
            'revoke@staff-test.example'
        );

        $invitationId = $result['invitation']['id'];

        $this->actingAs($context['user'])
            ->getJson('/api/staff/invitations?status=pending')
            ->assertOk()
            ->assertJsonFragment([
                'email' => 'revoke@staff-test.example',
                'status' => 'pending',
            ]);

        $this->actingAs($context['user'])
            ->deleteJson('/api/staff/invitations/'.$invitationId)
            ->assertOk()
            ->assertJsonPath('invitation.status', 'revoked');

        $this->assertNotNull(
            StaffInvitation::findOrFail($invitationId)->revoked_at
        );

        $this->actingAs($context['user'])
            ->getJson('/api/staff/invitations?status=revoked')
            ->assertOk()
            ->assertJsonFragment([
                'email' => 'revoke@staff-test.example',
                'status' => 'revoked',
            ]);

        // The authorized recipient receives the revocation notification.
        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $recipient->id,
            'type' => 'staff',
            'event_key' => 'staff-invitation:'.$invitationId.':revoked',
        ]);

        // The user who revoked the invitation is excluded.
        $this->assertDatabaseMissing('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event_key' => 'staff-invitation:'.$invitationId.':revoked',
        ]);

        $this->assertDatabaseCount('notifications', 1);
    }

    /**
     * Accepting an invitation for a new user creates their account,
     * tenant membership and professional record.
     */
    public function test_new_user_can_accept_invitation_and_create_professional_profile(): void
    {
        $context = $this->createContext('AcceptNewUser');

        $result = $this->createInvitation(
            $context,
            'dentist',
            'new.dentist@staff-test.example',
            [
                'first_name' => 'Luca',
                'last_name' => 'Neri',
                'professional_license_number' => 'OD-NEW-2026',
                'specialization' => 'Endodonzia',
                'biography' => 'Nuovo professionista.',
                'calendar_color' => '#8B5CF6',
            ]
        );

        $response = $this->postJson(
            '/api/staff/invitations/accept',
            [
                'token' => $result['token'],
                'password' => 'Strong-ClinicFlow-2026!',
                'password_confirmation' => 'Strong-ClinicFlow-2026!',
            ]
        );

        $response->assertCreated()
            ->assertJsonPath(
                'user.email',
                'new.dentist@staff-test.example'
            );

        $user = User::query()
            ->where('email', 'new.dentist@staff-test.example')
            ->firstOrFail();

        $this->assertNotNull($user->email_verified_at);

        $membership = TenantUser::query()
            ->where('tenant_id', $context['tenant']->id)
            ->where('user_id', $user->id)
            ->firstOrFail();

        $this->assertSame('active', $membership->status);
        $this->assertSame('Luca', $membership->first_name);
        $this->assertSame('Neri', $membership->last_name);
        $this->assertSame(
            $this->role('dentist')->id,
            $membership->role_id
        );

        $this->assertDatabaseHas('dentists', [
            'tenant_id' => $context['tenant']->id,
            'tenant_user_id' => $membership->id,
            'professional_license_number' => 'OD-NEW-2026',
            'specialization' => 'Endodonzia',
            'is_active' => true,
        ]);

        $invitation = StaffInvitation::findOrFail(
            $result['invitation']['id']
        );

        $this->assertNotNull($invitation->accepted_at);
        $this->assertSame($user->id, $invitation->accepted_user_id);

        // The owner receives the notification about the new collaborator.
        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'type' => 'staff',
            'event_key' => 'staff-membership:'.$membership->id.':accepted',
        ]);

        // The new collaborator does not receive their own notification.
        $this->assertDatabaseMissing('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $user->id,
            'event_key' => 'staff-membership:'.$membership->id.':accepted',
        ]);

        $this->assertDatabaseCount('notifications', 1);

        // A token can only be used once.
        $this->postJson('/api/staff/invitations/accept', [
            'token' => $result['token'],
            'password' => 'Strong-ClinicFlow-2026!',
            'password_confirmation' => 'Strong-ClinicFlow-2026!',
        ])->assertUnprocessable();
    }

    /**
     * An existing account can accept an invitation only while authenticated
     * with the same email address.
     */
    public function test_existing_user_can_accept_invitation_when_authenticated(): void
    {
        $context = $this->createContext('AcceptExistingUser');

        $existingUser = User::create([
            'name' => 'Existing Collaborator',
            'email' => 'existing@staff-test.example',
            'password' => 'ClinicFlow-Test-2026!',
        ]);

        $existingUser->forceFill([
            'email_verified_at' => now(),
        ])->save();

        $result = $this->createInvitation(
            $context,
            'assistant',
            'existing@staff-test.example'
        );

        $this->actingAs($existingUser)
            ->postJson('/api/staff/invitations/accept-authenticated', [
                'token' => $result['token'],
            ])
            ->assertOk()
            ->assertJsonPath(
                'user.email',
                'existing@staff-test.example'
            );

        $membership = TenantUser::query()
            ->where('tenant_id', $context['tenant']->id)
            ->where('user_id', $existingUser->id)
            ->firstOrFail();

        $this->assertSame('active', $membership->status);

        $this->assertDatabaseHas('tenant_users', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $existingUser->id,
            'first_name' => 'Marco',
            'last_name' => 'Invitato',
            'status' => 'active',
        ]);

        $this->assertNotNull(
            StaffInvitation::findOrFail(
                $result['invitation']['id']
            )->accepted_at
        );

        // The owner receives the notification about the new collaborator.
        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'type' => 'staff',
            'event_key' => 'staff-membership:'.$membership->id.':accepted',
        ]);

        // The existing collaborator does not receive their own notification.
        $this->assertDatabaseMissing('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $existingUser->id,
            'event_key' => 'staff-membership:'.$membership->id.':accepted',
        ]);

        $this->assertDatabaseCount('notifications', 1);
    }

    /**
     * An account already active in another tenant cannot accept
     * an invitation until multi-tenant support is implemented.
     */
    public function test_user_with_another_active_tenant_cannot_accept_invitation(): void
    {
        $invitingContext = $this->createContext('InvitingTenant');
        $existingContext = $this->createContext('ExistingTenant');

        $existingStaff = $this->createStaffMember(
            $existingContext,
            'assistant',
            [
                'email' => 'already.member@staff-test.example',
            ]
        );

        $result = $this->createInvitation(
            $invitingContext,
            'assistant',
            'already.member@staff-test.example'
        );

        $this->actingAs($existingStaff['user'])
            ->postJson('/api/staff/invitations/accept-authenticated', [
                'token' => $result['token'],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');

        $this->assertDatabaseMissing('tenant_users', [
            'tenant_id' => $invitingContext['tenant']->id,
            'user_id' => $existingStaff['user']->id,
        ]);

        $this->assertNull(
            StaffInvitation::findOrFail(
                $result['invitation']['id']
            )->accepted_at
        );

        $this->assertDatabaseCount('notifications', 0);
    }

    /**
     * An expired invitation cannot be accepted.
     */
    public function test_expired_invitation_cannot_be_accepted(): void
    {
        $context = $this->createContext('ExpiredInvitation');

        $result = $this->createInvitation(
            $context,
            'assistant',
            'expired@staff-test.example'
        );

        StaffInvitation::query()
            ->whereKey($result['invitation']['id'])
            ->update([
                'expires_at' => now()->subDay(),
            ]);

        $this->postJson('/api/staff/invitations/accept', [
            'token' => $result['token'],
            'password' => 'Strong-ClinicFlow-2026!',
            'password_confirmation' => 'Strong-ClinicFlow-2026!',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('token');

        $this->assertDatabaseMissing('users', [
            'email' => 'expired@staff-test.example',
        ]);

        $this->assertDatabaseCount('notifications', 0);
    }

    /**
     * A revoked invitation cannot be accepted.
     */
    public function test_revoked_invitation_cannot_be_accepted(): void
    {
        $context = $this->createContext('RevokedInvitation');

        $result = $this->createInvitation(
            $context,
            'assistant',
            'revoked@staff-test.example'
        );

        app(StaffService::class)->revokeInvitation(
            $context['membership'],
            $result['invitation']['id']
        );

        $this->postJson('/api/staff/invitations/accept', [
            'token' => $result['token'],
            'password' => 'Strong-ClinicFlow-2026!',
            'password_confirmation' => 'Strong-ClinicFlow-2026!',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('token');

        $this->assertDatabaseMissing('users', [
            'email' => 'revoked@staff-test.example',
        ]);

        $this->assertDatabaseCount('notifications', 0);
    }
}
