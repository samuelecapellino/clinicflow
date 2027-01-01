<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\InventoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InventoryItemController extends Controller
{
    public function index(
        Request $request,
        InventoryService $service
    ): JsonResponse {
        $membership = $this->membership($request);
        $tenantId = (int) $membership->tenant_id;

        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'category_id' => [
                'nullable',
                'integer',
                'min:1',
                Rule::exists('inventory_categories', 'id')
                    ->where('tenant_id', $tenantId),
            ],
            'status' => [
                'nullable',
                Rule::in(['all', 'active', 'inactive']),
            ],
            'stock_status' => [
                'nullable',
                Rule::in([
                    'all',
                    'in_stock',
                    'low_stock',
                    'out_of_stock',
                ]),
            ],
            'expiry' => [
                'nullable',
                Rule::in([
                    'all',
                    'expired',
                    'expiring',
                    'no_expiry',
                ]),
            ],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        return response()->json(
            $service->index($tenantId, $filters)
        );
    }

    public function show(
        Request $request,
        int $item,
        InventoryService $service
    ): JsonResponse {
        $tenantId = (int) $this->membership($request)->tenant_id;

        return response()->json([
            'item' => $service->show($tenantId, $item),
        ]);
    }

    public function store(
        Request $request,
        InventoryService $service
    ): JsonResponse {
        $membership = $this->membership($request);
        $tenantId = (int) $membership->tenant_id;

        $data = $request->validate([
            'category_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('inventory_categories', 'id')
                    ->where(fn ($query) => $query
                        ->where('tenant_id', $tenantId)
                        ->where('is_active', true)),
            ],
            'code' => [
                'required',
                'string',
                'max:80',
                Rule::unique('inventory_items', 'code')
                    ->where('tenant_id', $tenantId),
            ],
            'name' => ['required', 'string', 'max:180'],
            'description' => ['sometimes', 'nullable', 'string'],
            'unit' => ['sometimes', 'required', 'string', 'max:30'],
            'minimum_stock' => [
                'sometimes',
                'numeric',
                'min:0',
                'decimal:0,3',
            ],
            'unit_cost' => [
                'sometimes',
                'numeric',
                'min:0',
                'decimal:0,2',
            ],
            'supplier_name' => [
                'sometimes',
                'nullable',
                'string',
                'max:180',
            ],
            'supplier_reference' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
            'expiration_date' => [
                'sometimes',
                'nullable',
                'date',
            ],
            'batch_number' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
            'initial_stock' => [
                'sometimes',
                'numeric',
                'min:0',
                'decimal:0,3',
            ],
        ]);

        $item = $service->createItem(
            $tenantId,
            (int) $request->user()->id,
            $data
        );

        return response()->json([
            'message' => 'Prodotto registrato correttamente.',
            'item' => $item,
        ], 201);
    }

    public function update(
        Request $request,
        int $item,
        InventoryService $service
    ): JsonResponse {
        $membership = $this->membership($request);
        $tenantId = (int) $membership->tenant_id;

        $data = $request->validate([
            'category_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('inventory_categories', 'id')
                    ->where(fn ($query) => $query
                        ->where('tenant_id', $tenantId)
                        ->where('is_active', true)),
            ],
            'code' => [
                'sometimes',
                'required',
                'string',
                'max:80',
                Rule::unique('inventory_items', 'code')
                    ->where('tenant_id', $tenantId)
                    ->ignore($item),
            ],
            'name' => [
                'sometimes',
                'required',
                'string',
                'max:180',
            ],
            'description' => ['sometimes', 'nullable', 'string'],
            'unit' => ['sometimes', 'required', 'string', 'max:30'],
            'minimum_stock' => [
                'sometimes',
                'numeric',
                'min:0',
                'decimal:0,3',
            ],
            'unit_cost' => [
                'sometimes',
                'numeric',
                'min:0',
                'decimal:0,2',
            ],
            'supplier_name' => [
                'sometimes',
                'nullable',
                'string',
                'max:180',
            ],
            'supplier_reference' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
            'expiration_date' => [
                'sometimes',
                'nullable',
                'date',
            ],
            'batch_number' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
        ]);

        abort_if(
            $data === [],
            422,
            'Indica almeno un campo da aggiornare.'
        );

        $updated = $service->updateItem(
            $tenantId,
            $item,
            $data
        );

        return response()->json([
            'message' => 'Prodotto aggiornato correttamente.',
            'item' => $updated,
        ]);
    }

    public function updateStatus(
        Request $request,
        int $item,
        InventoryService $service
    ): JsonResponse {
        $data = $request->validate([
            'is_active' => ['required', 'boolean'],
        ]);

        $updated = $service->setItemActive(
            (int) $this->membership($request)->tenant_id,
            $item,
            (bool) $data['is_active']
        );

        return response()->json([
            'message' => $updated->is_active
                ? 'Prodotto riattivato correttamente.'
                : 'Prodotto disattivato correttamente.',
            'item' => $updated,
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
