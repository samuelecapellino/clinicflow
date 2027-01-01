<?php

namespace App\Services;

use App\Models\Dentist;
use App\Models\Role;
use App\Models\StaffInvitation;
use App\Models\TenantUser;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class StaffService
{
    private const PROFESSIONAL_ROLES = [
        'dentist',
        'hygienist',
    ];

    private const ASSIGNABLE_ROLES = [
        'admin',
        'dentist',
        'hygienist',
        'assistant',
        'receptionist',
        'accountant',
    ];

    /**
     * Return staff members belonging to the active tenant.
     */
    public function paginateStaff(
        TenantUser $actor,
        array $filters = []
    ): LengthAwarePaginator {
        $query = TenantUser::query()
            ->where('tenant_id', $actor->tenant_id)
            ->with([
                'user:id,name,email,email_verified_at',
                'role:id,name,slug',
                'dentist',
            ]);

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['role'])) {
            $query->whereHas(
                'role',
                fn (Builder $roleQuery) => $roleQuery
                    ->where('slug', $filters['role'])
            );
        }

        if (! empty($filters['search'])) {
            $search = trim($filters['search']);

            $query->where(function (Builder $builder) use ($search) {
                $builder
                    ->where('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhereHas(
                        'user',
                        fn (Builder $userQuery) => $userQuery
                            ->where('name', 'like', "%{$search}%")
                            ->orWhere('email', 'like', "%{$search}%")
                    );
            });
        }

        return $query
            ->orderBy('first_name')
            ->orderBy('last_name')
            ->paginate(
                min(max((int) ($filters['per_page'] ?? 15), 1), 50)
            )
            ->through(
                fn (TenantUser $membership): array =>
                    $this->formatStaffMember($membership)
            );
    }

    /**
     * Return one staff member with professional availability and absences.
     */
    public function findStaff(
        TenantUser $actor,
        int $staffId
    ): array {
        $membership = TenantUser::query()
            ->where('tenant_id', $actor->tenant_id)
            ->whereKey($staffId)
            ->with([
                'user:id,name,email,email_verified_at',
                'role:id,name,slug',
                'dentist.availabilities',
                'dentist.timeOff',
            ])
            ->firstOrFail();

        return $this->formatStaffMember($membership, true);
    }

    /**
     * Update a staff member's tenant-specific profile and role.
     */
    public function updateStaff(
        TenantUser $actor,
        int $staffId,
        array $data
    ): array {
        return DB::transaction(function () use (
            $actor,
            $staffId,
            $data
        ): array {
            $membership = TenantUser::query()
                ->where('tenant_id', $actor->tenant_id)
                ->whereKey($staffId)
                ->lockForUpdate()
                ->firstOrFail();

            $membership->loadMissing([
                'role',
                'user',
            ]);

            $this->assertCanManageTarget($actor, $membership);

            $profileFields = [
                'first_name',
                'last_name',
                'phone',
            ];

            foreach ($profileFields as $field) {
                if (array_key_exists($field, $data)) {
                    $membership->{$field} = $data[$field];
                }
            }

            if (
                array_key_exists('role_id', $data)
                && (int) $data['role_id'] !== (int) $membership->role_id
            ) {
                $newRole = $this->resolveAssignableRole(
                    $actor,
                    (int) $data['role_id']
                );

                $membership->role_id = $newRole->id;
            }

            $membership->save();

            $membership->load('role');

            $this->syncProfessionalProfile(
                $membership,
                $data
            );

            return $this->findStaff(
                $actor,
                (int) $membership->id
            );
        }, 3);
    }

    /**
     * Suspend or reactivate a staff membership.
     *
     * Historical appointments and professional records are preserved.
     */
    public function updateStaffStatus(
        TenantUser $actor,
        int $staffId,
        string $status
    ): array {
        if (! in_array($status, ['active', 'suspended'], true)) {
            $this->validationError(
                'status',
                'Lo stato richiesto non è valido.'
            );
        }

        if (
            (int) $actor->id === $staffId
            && $status === 'suspended'
        ) {
            $this->validationError(
                'status',
                'Non puoi sospendere il tuo stesso account.'
            );
        }

        return DB::transaction(function () use (
            $actor,
            $staffId,
            $status
        ): array {
            $membership = TenantUser::query()
                ->where('tenant_id', $actor->tenant_id)
                ->whereKey($staffId)
                ->lockForUpdate()
                ->firstOrFail();

            $membership->loadMissing('role');

            $this->assertCanManageTarget($actor, $membership);

            $membership->status = $status;
            $membership->save();

            $dentist = Dentist::query()
                ->where('tenant_id', $actor->tenant_id)
                ->where('tenant_user_id', $membership->id)
                ->first();

            if ($dentist !== null) {
                $dentist->is_active = $status === 'active'
                    && in_array(
                        $membership->role?->slug,
                        self::PROFESSIONAL_ROLES,
                        true
                    );

                $dentist->save();
            }

            return $this->findStaff(
                $actor,
                (int) $membership->id
            );
        }, 3);
    }

    /**
     * Create an invitation and return its one-time plain token.
     *
     * Only the token hash is stored in the database.
     */
    public function createInvitation(
        TenantUser $actor,
        User $creator,
        array $data
    ): array {
        $role = $this->resolveAssignableRole(
            $actor,
            (int) $data['role_id']
        );

        $email = Str::lower(trim($data['email']));

        $existingUser = User::query()
            ->where('email', $email)
            ->first();

        if (
            $existingUser !== null
            && TenantUser::query()
                ->where('tenant_id', $actor->tenant_id)
                ->where('user_id', $existingUser->id)
                ->exists()
        ) {
            $this->validationError(
                'email',
                'Questo utente appartiene già allo studio.'
            );
        }

        $pendingInvitation = StaffInvitation::query()
            ->where('tenant_id', $actor->tenant_id)
            ->where('email', $email)
            ->whereNull('accepted_at')
            ->whereNull('revoked_at')
            ->where('expires_at', '>', now())
            ->exists();

        if ($pendingInvitation) {
            $this->validationError(
                'email',
                'Esiste già un invito attivo per questo indirizzo email.'
            );
        }

        $plainToken = Str::random(64);

        $invitation = StaffInvitation::create([
            'tenant_id' => $actor->tenant_id,
            'first_name' => trim($data['first_name']),
            'last_name' => trim($data['last_name']),
            'email' => $email,
            'phone' => $data['phone'] ?? null,
            'role_id' => $role->id,
            'professional_license_number' =>
                $data['professional_license_number'] ?? null,
            'specialization' => $data['specialization'] ?? null,
            'biography' => $data['biography'] ?? null,
            'calendar_color' => $data['calendar_color'] ?? '#6366F1',
            'token_hash' => hash('sha256', $plainToken),
            'expires_at' => now()->addDays(7),
            'created_by' => $creator->id,
        ]);

        $invitation->load('role');

        return [
            'invitation' => $this->formatInvitation($invitation),
            // Returned once to the authorized studio administrator.
            // Never store or log this plain token.
            'token' => $plainToken,
        ];
    }

    /**
     * Return invitations for the active tenant.
     */
    public function paginateInvitations(
        TenantUser $actor,
        array $filters = []
    ): LengthAwarePaginator {
        $query = StaffInvitation::query()
            ->where('tenant_id', $actor->tenant_id)
            ->with([
                'role:id,name,slug',
                'creator:id,name,email',
            ]);

        if (! empty($filters['search'])) {
            $search = trim($filters['search']);

            $query->where(function (Builder $builder) use ($search) {
                $builder
                    ->where('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if (! empty($filters['status'])) {
            $now = now();

            match ($filters['status']) {
                'pending' => $query
                    ->whereNull('accepted_at')
                    ->whereNull('revoked_at')
                    ->where('expires_at', '>', $now),

                'expired' => $query
                    ->whereNull('accepted_at')
                    ->whereNull('revoked_at')
                    ->where('expires_at', '<=', $now),

                'accepted' => $query->whereNotNull('accepted_at'),

                'revoked' => $query->whereNotNull('revoked_at'),

                default => null,
            };
        }

        return $query
            ->latest()
            ->paginate(
                min(max((int) ($filters['per_page'] ?? 15), 1), 50)
            )
            ->through(
                fn (StaffInvitation $invitation): array =>
                    $this->formatInvitation($invitation)
            );
    }

    /**
     * Revoke an invitation that has not already been accepted.
     */
    public function revokeInvitation(
        TenantUser $actor,
        int $invitationId
    ): array {
        $invitation = StaffInvitation::query()
            ->where('tenant_id', $actor->tenant_id)
            ->whereKey($invitationId)
            ->firstOrFail();

        if ($invitation->accepted_at !== null) {
            $this->validationError(
                'invitation',
                'Un invito già accettato non può essere revocato.'
            );
        }

        if ($invitation->revoked_at === null) {
            $invitation->revoked_at = now();
            $invitation->save();
        }

        return $this->formatInvitation(
            $invitation->load('role', 'creator')
        );
    }

    /**
     * Accept an invitation.
     *
     * New users provide a password.
     * Existing users must already be authenticated with the invited email.
     *
     * The current application supports only one active tenant membership
     * per user. Invitations cannot bypass this restriction.
     */
    public function acceptInvitation(
        string $plainToken,
        ?User $authenticatedUser = null,
        ?string $password = null
    ): User {
        if (strlen($plainToken) < 32 || strlen($plainToken) > 128) {
            $this->validationError(
                'token',
                'Il link di invito non è valido.'
            );
        }

        return DB::transaction(function () use (
            $plainToken,
            $authenticatedUser,
            $password
        ): User {
            $invitation = StaffInvitation::query()
                ->where('token_hash', hash('sha256', $plainToken))
                ->lockForUpdate()
                ->first();

            if (
                $invitation === null
                || ! $invitation->isPending()
            ) {
                $this->validationError(
                    'token',
                    'L’invito non è valido, è scaduto o è già stato utilizzato.'
                );
            }

            $user = User::query()
                ->where('email', $invitation->email)
                ->lockForUpdate()
                ->first();

            if ($user !== null) {
                /*
                 * The current ActiveTenantResolver supports only one
                 * active tenant membership per user. Prevent acceptance
                 * if this account already belongs to another active studio.
                 */
                $hasOtherActiveMembership = TenantUser::query()
                    ->where('user_id', $user->id)
                    ->where('status', 'active')
                    ->where('tenant_id', '!=', $invitation->tenant_id)
                    ->exists();

                if ($hasOtherActiveMembership) {
                    $this->validationError(
                        'email',
                        'Questo account appartiene già a un altro studio attivo. La gestione multi-studio non è ancora disponibile.'
                    );
                }

                if (
                    $authenticatedUser === null
                    || (int) $authenticatedUser->id !== (int) $user->id
                ) {
                    $this->validationError(
                        'email',
                        'Per accettare questo invito devi accedere con l’account associato all’indirizzo invitato.'
                    );
                }
            } else {
                if ($authenticatedUser !== null) {
                    $this->validationError(
                        'email',
                        'L’account autenticato non corrisponde all’indirizzo invitato.'
                    );
                }

                if ($password === null || $password === '') {
                    $this->validationError(
                        'password',
                        'Inserisci una password per creare il tuo account.'
                    );
                }

                $user = User::create([
                    'name' => trim(
                        $invitation->first_name . ' ' . $invitation->last_name
                    ),
                    'email' => $invitation->email,
                    'password' => $password,
                ]);
            }

            if (
                TenantUser::query()
                    ->where('tenant_id', $invitation->tenant_id)
                    ->where('user_id', $user->id)
                    ->exists()
            ) {
                $this->validationError(
                    'email',
                    'Questo account risulta già associato allo studio.'
                );
            }

            /*
             * Successful acceptance proves control of the invited email,
             * because the invitation token is delivered to that address.
             */
            if ($user->email_verified_at === null) {
                $user->forceFill([
                    'email_verified_at' => now(),
                ])->save();
            }

            $role = $invitation->role;

            if ($role === null || $role->scope !== 'tenant') {
                $this->validationError(
                    'invitation',
                    'Il ruolo associato all’invito non è valido.'
                );
            }

            $membership = TenantUser::create([
                'tenant_id' => $invitation->tenant_id,
                'user_id' => $user->id,
                'role_id' => $role->id,
                'first_name' => $invitation->first_name,
                'last_name' => $invitation->last_name,
                'phone' => $invitation->phone,
                'status' => 'active',
                'joined_at' => now(),
            ]);

            if (in_array(
                $role->slug,
                self::PROFESSIONAL_ROLES,
                true
            )) {
                Dentist::create([
                    'tenant_id' => $invitation->tenant_id,
                    'tenant_user_id' => $membership->id,
                    'professional_license_number' =>
                        $invitation->professional_license_number,
                    'specialization' => $invitation->specialization,
                    'biography' => $invitation->biography,
                    'calendar_color' => $invitation->calendar_color,
                    'is_active' => true,
                ]);
            }

            $invitation->accepted_at = now();
            $invitation->accepted_user_id = $user->id;
            $invitation->save();

            return $user;
        }, 3);
    }

    /**
     * Ensure the actor can manage the target membership.
     */
    private function assertCanManageTarget(
        TenantUser $actor,
        TenantUser $target
    ): void {
        $actor->loadMissing('role');
        $target->loadMissing('role');

        $actorRole = $actor->role?->slug;
        $targetRole = $target->role?->slug;

        if (! in_array($actorRole, ['owner', 'admin'], true)) {
            abort(
                403,
                'Non hai i permessi per gestire il personale.'
            );
        }

        if ($targetRole === 'owner') {
            $this->validationError(
                'staff',
                'L’account proprietario dello studio non può essere modificato da questa funzione.'
            );
        }

        if (
            $actorRole === 'admin'
            && $targetRole === 'admin'
            && (int) $actor->id !== (int) $target->id
        ) {
            abort(
                403,
                'Un amministratore non può modificare un altro amministratore.'
            );
        }
    }

    /**
     * Resolve a tenant role that the actor is allowed to assign.
     */
    private function resolveAssignableRole(
        TenantUser $actor,
        int $roleId
    ): Role {
        $actor->loadMissing('role');

        $actorRole = $actor->role?->slug;

        if (! in_array($actorRole, ['owner', 'admin'], true)) {
            abort(
                403,
                'Non hai i permessi per assegnare ruoli al personale.'
            );
        }

        $role = Role::query()
            ->where('scope', 'tenant')
            ->whereKey($roleId)
            ->first();

        if (
            $role === null
            || ! in_array(
                $role->slug,
                self::ASSIGNABLE_ROLES,
                true
            )
        ) {
            $this->validationError(
                'role_id',
                'Il ruolo selezionato non è valido.'
            );
        }

        if ($actorRole === 'admin' && $role->slug === 'admin') {
            abort(
                403,
                'Un amministratore non può assegnare il ruolo Admin.'
            );
        }

        return $role;
    }

    /**
     * Create, update or deactivate the professional record when necessary.
     */
    private function syncProfessionalProfile(
        TenantUser $membership,
        array $data
    ): void {
        $membership->loadMissing('role');

        $isProfessional = in_array(
            $membership->role?->slug,
            self::PROFESSIONAL_ROLES,
            true
        );

        $dentist = Dentist::query()
            ->where('tenant_id', $membership->tenant_id)
            ->where('tenant_user_id', $membership->id)
            ->first();

        if (! $isProfessional) {
            if ($dentist !== null && $dentist->is_active) {
                $dentist->is_active = false;
                $dentist->save();
            }

            return;
        }

        if ($dentist === null) {
            $dentist = new Dentist([
                'tenant_id' => $membership->tenant_id,
                'tenant_user_id' => $membership->id,
                'calendar_color' => '#6366F1',
            ]);
        }

        $fields = [
            'professional_license_number',
            'specialization',
            'biography',
            'calendar_color',
        ];

        foreach ($fields as $field) {
            if (array_key_exists($field, $data)) {
                $dentist->{$field} = $data[$field];
            }
        }

        $dentist->is_active = $membership->status === 'active';
        $dentist->save();
    }

    /**
     * Format a staff member for API responses.
     */
    private function formatStaffMember(
        TenantUser $membership,
        bool $includeSchedule = false
    ): array {
        $dentist = $membership->dentist;

        $result = [
            'id' => $membership->id,
            'user_id' => $membership->user_id,
            'first_name' => $membership->first_name,
            'last_name' => $membership->last_name,
            'phone' => $membership->phone,
            'email' => $membership->user?->email,
            'account_name' => $membership->user?->name,
            'email_verified_at' => $membership->user?->email_verified_at,
            'status' => $membership->status,
            'joined_at' => $membership->joined_at,
            'role' => $membership->role ? [
                'id' => $membership->role->id,
                'name' => $membership->role->name,
                'slug' => $membership->role->slug,
            ] : null,
            'professional_profile' => $dentist ? [
                'id' => $dentist->id,
                'professional_license_number' =>
                    $dentist->professional_license_number,
                'specialization' => $dentist->specialization,
                'biography' => $dentist->biography,
                'calendar_color' => $dentist->calendar_color,
                'is_active' => $dentist->is_active,
            ] : null,
        ];

        if ($includeSchedule && $dentist !== null) {
            $result['professional_profile']['availabilities'] =
                $dentist->availabilities
                    ->map(fn ($availability): array =>
                        $availability->toArray()
                    )
                    ->values()
                    ->all();

            $result['professional_profile']['time_off'] =
                $dentist->timeOff
                    ->map(fn ($timeOff): array =>
                        $timeOff->toArray()
                    )
                    ->values()
                    ->all();
        }

        return $result;
    }

    /**
     * Format an invitation without exposing its stored token hash.
     */
    private function formatInvitation(
        StaffInvitation $invitation
    ): array {
        $status = match (true) {
            $invitation->accepted_at !== null => 'accepted',
            $invitation->revoked_at !== null => 'revoked',
            $invitation->expires_at?->isPast() => 'expired',
            default => 'pending',
        };

        return [
            'id' => $invitation->id,
            'first_name' => $invitation->first_name,
            'last_name' => $invitation->last_name,
            'email' => $invitation->email,
            'phone' => $invitation->phone,
            'role' => $invitation->role ? [
                'id' => $invitation->role->id,
                'name' => $invitation->role->name,
                'slug' => $invitation->role->slug,
            ] : null,
            'status' => $status,
            'expires_at' => $invitation->expires_at,
            'accepted_at' => $invitation->accepted_at,
            'revoked_at' => $invitation->revoked_at,
            'created_at' => $invitation->created_at,
            'creator' => $invitation->creator ? [
                'id' => $invitation->creator->id,
                'name' => $invitation->creator->name,
            ] : null,
        ];
    }

    /**
     * Throw a structured validation error.
     */
    private function validationError(
        string $field,
        string $message
    ): never {
        throw ValidationException::withMessages([
            $field => [$message],
        ]);
    }
}