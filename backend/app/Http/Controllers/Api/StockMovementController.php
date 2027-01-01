<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\StockMovementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class StockMovementController extends Controller
{
    public function index(
        Request $request,
        StockMovementService $service
    ): JsonResponse {
        $membership = $this->membership($request);
        $tenantId = (int) $membership->tenant_id;

        $filters = $request->validate([
            'inventory_item_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
                Rule::exists('inventory_items', 'id')
                    ->where('tenant_id', $tenantId),
            ],
            'type' => [
                'nullable',
                Rule::in([
                    'purchase',
                    'usage',
                    'return',
                    'adjustment_in',
                    'adjustment_out',
                    'initial_stock',
                ]),
            ],
            'search' => ['nullable', 'string', 'max:120'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        return response()->json(
            $service->index($tenantId, $filters)
        );
    }

    public function store(
        Request $request,
        int $item,
        StockMovementService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $data = $request->validate([
            'type' => [
                'required',
                Rule::in([
                    'purchase',
                    'usage',
                    'return',
                    'adjustment_in',
                    'adjustment_out',
                ]),
            ],
            'quantity' => [
                'required',
                'numeric',
                'gt:0',
                'decimal:0,3',
            ],
            'unit_cost' => [
                'sometimes',
                'nullable',
                'numeric',
                'min:0',
                'decimal:0,2',
            ],
            'reference' => [
                'sometimes',
                'nullable',
                'string',
                'max:120',
            ],
            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:5000',
            ],
            'occurred_at' => [
                'sometimes',
                'nullable',
                'date',
            ],
        ]);

        $movement = $service->store(
            (int) $membership->tenant_id,
            (int) $request->user()->id,
            $item,
            $data
        );

        return response()->json([
            'message' => 'Movimento registrato correttamente.',
            'movement' => $movement,
        ], 201);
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
