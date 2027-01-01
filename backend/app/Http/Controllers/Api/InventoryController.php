<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InventoryController extends Controller
{
    public function summary(
        Request $request,
        InventoryService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        return response()->json([
            'summary' => $service->summary(
                (int) $membership->tenant_id
            ),
        ]);
    }

    private function membership(Request $request): TenantUser
    {
        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        abort_unless(
            $membership instanceof TenantUser,
            403,
            'Contesto dello studio non disponibile.'
        );

        return $membership;
    }
}
