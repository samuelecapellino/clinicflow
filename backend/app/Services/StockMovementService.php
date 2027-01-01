<?php

namespace App\Services;

use App\Models\InventoryItem;
use App\Models\StockMovement;
use App\Models\Tenant;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockMovementService
{
    private const ADDITIVE_TYPES = [
        'purchase',
        'return',
        'adjustment_in',
    ];

    private const SUBTRACTIVE_TYPES = [
        'usage',
        'adjustment_out',
    ];

    public function index(
        int $tenantId,
        array $filters
    ): LengthAwarePaginator {
        $query = StockMovement::query()
            ->where('tenant_id', $tenantId)
            ->with([
                'inventoryItem' => fn ($builder) => $builder
                    ->withTrashed()
                    ->select([
                        'id',
                        'tenant_id',
                        'code',
                        'name',
                        'unit',
                    ]),
                'creator:id,name',
            ]);

        if (! empty($filters['inventory_item_id'])) {
            $query->where(
                'inventory_item_id',
                (int) $filters['inventory_item_id']
            );
        }

        if (! empty($filters['type'])) {
            $query->where('type', $filters['type']);
        }

        if (! empty($filters['from'])) {
            $query->whereDate(
                'occurred_at',
                '>=',
                $filters['from']
            );
        }

        if (! empty($filters['to'])) {
            $query->whereDate(
                'occurred_at',
                '<=',
                $filters['to']
            );
        }

        if (! empty($filters['search'])) {
            $search = trim($filters['search']);

            $query->where(function ($builder) use ($search): void {
                $builder
                    ->where('reference', 'like', "%{$search}%")
                    ->orWhere('notes', 'like', "%{$search}%")
                    ->orWhereHas('inventoryItem', function ($itemQuery) use ($search): void {
                        $itemQuery
                            ->withTrashed()
                            ->where(function ($itemBuilder) use ($search): void {
                                $itemBuilder
                                    ->where('name', 'like', "%{$search}%")
                                    ->orWhere('code', 'like', "%{$search}%");
                            });
                    });
            });
        }

        return $query
            ->orderByDesc('occurred_at')
            ->orderByDesc('id')
            ->paginate((int) ($filters['per_page'] ?? 20))
            ->withQueryString();
    }

    public function store(
        int $tenantId,
        int $userId,
        int $itemId,
        array $data
    ): StockMovement {
        return DB::transaction(function () use (
            $tenantId,
            $userId,
            $itemId,
            $data
        ): StockMovement {
            Tenant::query()
                ->whereKey($tenantId)
                ->lockForUpdate()
                ->firstOrFail();

            $item = InventoryItem::query()
                ->where('tenant_id', $tenantId)
                ->whereKey($itemId)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $item->is_active) {
                throw ValidationException::withMessages([
                    'inventory_item_id' => [
                        'Non è possibile registrare movimenti per un prodotto disattivato.',
                    ],
                ]);
            }

            $type = $data['type'];

            if (
                ! in_array($type, self::ADDITIVE_TYPES, true)
                && ! in_array($type, self::SUBTRACTIVE_TYPES, true)
            ) {
                throw ValidationException::withMessages([
                    'type' => [
                        'Tipo di movimento non supportato.',
                    ],
                ]);
            }

            $quantityMilli = $this->toMilli($data['quantity']);

            if ($quantityMilli <= 0) {
                throw ValidationException::withMessages([
                    'quantity' => [
                        'La quantità deve essere maggiore di zero.',
                    ],
                ]);
            }

            $currentStockMilli = $this->toMilli(
                $item->current_stock
            );

            $isAdditive = in_array(
                $type,
                self::ADDITIVE_TYPES,
                true
            );

            $newStockMilli = $isAdditive
                ? $currentStockMilli + $quantityMilli
                : $currentStockMilli - $quantityMilli;

            if ($newStockMilli < 0) {
                throw ValidationException::withMessages([
                    'quantity' => [
                        'La quantità richiesta supera la giacenza disponibile.',
                    ],
                ]);
            }

            $movement = StockMovement::create([
                'tenant_id' => $tenantId,
                'inventory_item_id' => $item->id,
                'type' => $type,
                'quantity' => $this->fromMilli($quantityMilli),
                'unit_cost' => $data['unit_cost'] ?? null,
                'reference' => $data['reference'] ?? null,
                'notes' => $data['notes'] ?? null,
                'occurred_at' => $data['occurred_at'] ?? now(),
                'created_by' => $userId,
            ]);

            $item->current_stock = $this->fromMilli(
                $newStockMilli
            );

            if (
                $type === 'purchase'
                && array_key_exists('unit_cost', $data)
                && $data['unit_cost'] !== null
            ) {
                $item->unit_cost = $data['unit_cost'];
            }

            $item->save();

            return $movement->load([
                'inventoryItem' => fn ($builder) => $builder
                    ->withTrashed()
                    ->select([
                        'id',
                        'tenant_id',
                        'code',
                        'name',
                        'unit',
                        'current_stock',
                    ]),
                'creator:id,name',
            ]);
        }, 3);
    }

    private function toMilli(mixed $value): int
    {
        return (int) round(
            (float) $value * 1000,
            0,
            PHP_ROUND_HALF_UP
        );
    }

    private function fromMilli(int $value): string
    {
        return sprintf(
            '%d.%03d',
            intdiv($value, 1000),
            $value % 1000
        );
    }
}
