<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\TreatmentCatalogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TreatmentCategoryController extends Controller
{
    public function index(
        Request $request,
        TreatmentCatalogService $service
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
        TreatmentCatalogService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $data = $request->validate([
            'name' => [
                'required',
                'string',
                'max:100',
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
                'max:2000',
            ],
        ]);

        $category = $service->createCategory(
            (int) $membership->tenant_id,
            $data
        );

        return response()->json([
            'message' => 'Categoria creata correttamente.',
            'category' => $category,
        ], 201);
    }

    public function update(
        Request $request,
        int $category,
        TreatmentCatalogService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $data = $request->validate([
            'name' => [
                'sometimes',
                'required',
                'string',
                'max:100',
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
                'max:2000',
            ],
        ]);

        abort_if(
            $data === [],
            422,
            'Indica almeno un campo da aggiornare.'
        );

        $updated = $service->updateCategory(
            (int) $membership->tenant_id,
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
        TreatmentCatalogService $service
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