<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\TreatmentCatalogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TreatmentCatalogController extends Controller
{
    public function index(
        Request $request,
        TreatmentCatalogService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $filters = $request->validate([
            'search' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
            'category_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
            ],
            'status' => [
                'sometimes',
                Rule::in(['active', 'inactive', 'all']),
            ],
            'per_page' => [
                'sometimes',
                'integer',
                'between:5,100',
            ],
            'page' => [
                'sometimes',
                'integer',
                'min:1',
            ],
        ]);

        return response()->json([
            'treatments' => $service->index(
                (int) $membership->tenant_id,
                $filters
            ),
        ]);
    }

    public function store(
        Request $request,
        TreatmentCatalogService $service
    ): JsonResponse {
        $membership = $this->membership($request);
        $tenantId = (int) $membership->tenant_id;

        $data = $request->validate([
            'code' => [
                'required',
                'string',
                'max:50',
                Rule::unique('treatments', 'code')
                    ->where('tenant_id', $tenantId),
            ],
            'name' => [
                'required',
                'string',
                'max:150',
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
                'max:10000',
            ],
            'category_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('treatment_categories', 'id')
                    ->where('tenant_id', $tenantId)
                    ->where('is_active', true),
            ],
            'duration_minutes' => [
                'required',
                'integer',
                'min:1',
                'max:65535',
            ],
            'price' => [
                'required',
                'numeric',
                'min:0',
                'max:99999999.99',
            ],
        ]);

        $treatment = $service->createTreatment($tenantId, $data);

        return response()->json([
            'message' => 'Prestazione creata correttamente.',
            'treatment' => $treatment,
        ], 201);
    }

    public function update(
        Request $request,
        int $treatment,
        TreatmentCatalogService $service
    ): JsonResponse {
        $membership = $this->membership($request);
        $tenantId = (int) $membership->tenant_id;

        $data = $request->validate([
            'code' => [
                'sometimes',
                'required',
                'string',
                'max:50',
                Rule::unique('treatments', 'code')
                    ->where('tenant_id', $tenantId)
                    ->ignore($treatment),
            ],
            'name' => [
                'sometimes',
                'required',
                'string',
                'max:150',
            ],
            'description' => [
                'sometimes',
                'nullable',
                'string',
                'max:10000',
            ],
            'category_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('treatment_categories', 'id')
                    ->where('tenant_id', $tenantId)
                    ->where('is_active', true),
            ],
            'duration_minutes' => [
                'sometimes',
                'required',
                'integer',
                'min:1',
                'max:65535',
            ],
            'price' => [
                'sometimes',
                'required',
                'numeric',
                'min:0',
                'max:99999999.99',
            ],
        ]);

        $updated = $service->updateTreatment(
            $tenantId,
            $treatment,
            $data
        );

        return response()->json([
            'message' => 'Prestazione aggiornata correttamente.',
            'treatment' => $updated,
        ]);
    }

    public function updateStatus(
        Request $request,
        int $treatment,
        TreatmentCatalogService $service
    ): JsonResponse {
        $data = $request->validate([
            'is_active' => [
                'required',
                'boolean',
            ],
        ]);

        $updated = $service->setTreatmentActive(
            (int) $this->membership($request)->tenant_id,
            $treatment,
            (bool) $data['is_active']
        );

        return response()->json([
            'message' => $updated->is_active
                ? 'Prestazione riattivata correttamente.'
                : 'Prestazione disattivata correttamente.',
            'treatment' => $updated,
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