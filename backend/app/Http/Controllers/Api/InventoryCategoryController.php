<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InventoryCategoryController extends Controller
{
    public function index(
        Request $request,
        InventoryService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        return response()->json([
            'categories' => $service->categories(
                (int) $membership->tenant_id
            ),
        ]);
    }

    public function store(
        Request $request,
        InventoryService $service
    ): JsonResponse {
        $membership = $this->membership($request);
        $tenantId = (int) $membership->tenant_id;

        $data = $request->validate([
            'name' => [
                'required',
                'string',
                'max:120',
                Rule::unique('inventory_categories', 'name')
                    ->where('tenant_id', $tenantId),
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
                'max:255',
            ],
        ]);

        $category = $service->createCategory($tenantId, $data);

        return response()->json([
            'message' => 'Categoria creata correttamente.',
            'category' => $category,
        ], 201);
    }

    public function update(
        Request $request,
        int $category,
        InventoryService $service
    ): JsonResponse {
        $membership = $this->membership($request);
        $tenantId = (int) $membership->tenant_id;

        $data = $request->validate([
            'name' => [
                'sometimes',
                'required',
                'string',
                'max:120',
                Rule::unique('inventory_categories', 'name')
                    ->where('tenant_id', $tenantId)
                    ->ignore($category),
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
                'max:255',
            ],
        ]);

        abort_if(
            $data === [],
            422,
            'Indica almeno un campo da aggiornare.'
        );

        $updated = $service->updateCategory(
            $tenantId,
            $category,
            $data
        );

        return response()->json([
            'message' => 'Categoria aggiornata correttamente.',
            'category' => $updated,
        ]);
    }

    public function updateStatus(
        Request $request,
        int $category,
        InventoryService $service
    ): JsonResponse {
        $data = $request->validate([
            'is_active' => [
                'required',
                'boolean',
            ],
        ]);

        $updated = $service->setCategoryActive(
            (int) $this->membership($request)->tenant_id,
            $category,
            (bool) $data['is_active']
        );

        return response()->json([
            'message' => $updated->is_active
                ? 'Categoria riattivata correttamente.'
                : 'Categoria disattivata correttamente.',
            'category' => $updated,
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
