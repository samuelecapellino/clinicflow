<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Services\ActiveTenantResolver;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureTenantPermission
{
    public function __construct(
        private readonly ActiveTenantResolver $tenantResolver
    ) {
    }

    /**
     * Handle an incoming request.
     */
    public function handle(
        Request $request,
        Closure $next,
        string $permission
    ): Response {
        $user = $request->user();

        if (! $user instanceof User) {
            abort(401, 'Autenticazione richiesta.');
        }

        $membership = $this->tenantResolver->resolveMembership($user);

        if (! $this->tenantResolver->hasPermission(
            $membership,
            $permission
        )) {
            abort(
                403,
                'Non disponi delle autorizzazioni necessarie per questa operazione.'
            );
        }

        // Make the resolved tenant context available to downstream controllers.
        $request->attributes->set(
            'active_tenant',
            $membership->tenant
        );

        $request->attributes->set(
            'active_tenant_membership',
            $membership
        );

        return $next($request);
    }
}
