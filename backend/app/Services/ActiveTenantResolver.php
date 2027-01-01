<?php

namespace App\Services;

use App\Models\Permission;
use App\Models\TenantUser;
use App\Models\User;

class ActiveTenantResolver
{
    /**
     * Resolve the only active tenant membership of the authenticated user.
     */
    public function resolveMembership(User $user): TenantUser
    {
        $memberships = $user->tenantUsers()
            ->with([
                'tenant',
                'role.permissions',
            ])
            ->where('status', 'active')
            ->get()
            ->filter(
                fn (TenantUser $membership): bool =>
                    $membership->tenant?->status === 'active'
            )
            ->values();

        if ($memberships->isEmpty()) {
            abort(
                403,
                'Non hai uno studio attivo associato al tuo account.'
            );
        }

        if ($memberships->count() > 1) {
            abort(
                409,
                'Il tuo account appartiene a più studi. Seleziona uno studio attivo.'
            );
        }

        $membership = $memberships->first();

        if (! $membership instanceof TenantUser) {
            abort(403, 'Impossibile identificare lo studio attivo.');
        }

        return $membership;
    }

    /**
     * Check whether the membership role has a specific tenant permission.
     */
    public function hasPermission(
        TenantUser $membership,
        string $permissionSlug
    ): bool {
        $role = $membership->role;

        if ($role === null || $role->scope !== 'tenant') {
            return false;
        }

        return $role->permissions->contains(
            fn (Permission $permission): bool =>
                $permission->scope === 'tenant'
                && $permission->slug === $permissionSlug
        );
    }
}
