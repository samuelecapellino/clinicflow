<?php

namespace App\Services;

use App\Models\InventoryCategory;
use App\Models\InventoryItem;
use App\Models\StockMovement;
use App\Models\Tenant;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InventoryService
{
    public function summary(int $tenantId): array
    {
        $items = InventoryItem::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true);

        $today = today();

        $inventoryValue = InventoryItem::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->selectRaw(
                'COALESCE(SUM(current_stock * unit_cost), 0) as total'
            )
            ->value('total');

        return [
            'total_items' => (clone $items)->count(),

            'low_stock_items' => (clone $items)
                ->where('current_stock', '>', 0)
                ->whereColumn('current_stock', '<=', 'minimum_stock')
                ->count(),

            'out_of_stock_items' => (clone $items)
                ->where('current_stock', '<=', 0)
                ->count(),

            'expiring_soon_items' => (clone $items)
                ->whereNotNull('expiration_date')
                ->whereBetween('expiration_date', [
                    $today,
                    $today->copy()->addDays(30),
                ])
                ->count(),

            'expired_items' => (clone $items)
                ->whereNotNull('expiration_date')
                ->whereDate('expiration_date', '<', $today)
                ->count(),

            'inventory_value' => (string) $inventoryValue,
        ];
    }

    public function categories(int $tenantId)
    {
        return InventoryCategory::query()
            ->where('tenant_id', $tenantId)
            ->withCount('items')
            ->withCount([
                'items as active_items_count' => fn ($query) => $query->where('is_active', true),
            ])
            ->orderBy('name')
            ->get();
    }

    public function createCategory(
        int $tenantId,
        array $data
    ): InventoryCategory {
        return InventoryCategory::create([
            'tenant_id' => $tenantId,
            'name' => trim($data['name']),
            'description' => $data['description'] ?? null,
            'is_active' => true,
        ]);
    }

    public function updateCategory(
        int $tenantId,
        int $categoryId,
        array $data
    ): InventoryCategory {
        $category = InventoryCategory::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($categoryId);

        $category->fill($data);
        $category->save();

        return $category->loadCount('items');
    }

    public function setCategoryActive(
        int $tenantId,
        int $categoryId,
        bool $isActive
    ): InventoryCategory {
        $category = InventoryCategory::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($categoryId);

        $category->is_active = $isActive;
        $category->save();

        return $category->loadCount('items');
    }

    public function index(
        int $tenantId,
        array $filters
    ): LengthAwarePaginator {
        $query = InventoryItem::query()
            ->where('tenant_id', $tenantId)
            ->with('category:id,name')
            ->withCount('movements');

        $search = trim($filters['search'] ?? '');

        if ($search !== '') {
            $query->where(function ($builder) use ($search): void {
                $builder
                    ->where('code', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%")
                    ->orWhere('supplier_name', 'like', "%{$search}%")
                    ->orWhere('supplier_reference', 'like', "%{$search}%")
                    ->orWhere('batch_number', 'like', "%{$search}%");
            });
        }

        if (! empty($filters['category_id'])) {
            $query->where(
                'category_id',
                (int) $filters['category_id']
            );
        }

        $status = $filters['status'] ?? 'active';

        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'inactive') {
            $query->where('is_active', false);
        }

        $stockStatus = $filters['stock_status'] ?? 'all';

        if ($stockStatus === 'out_of_stock') {
            $query->where('current_stock', '<=', 0);
        } elseif ($stockStatus === 'low_stock') {
            $query
                ->where('current_stock', '>', 0)
                ->whereColumn('current_stock', '<=', 'minimum_stock');
        } elseif ($stockStatus === 'in_stock') {
            $query->whereColumn('current_stock', '>', 'minimum_stock');
        }

        $expiry = $filters['expiry'] ?? 'all';

        if ($expiry === 'expired') {
            $query
                ->whereNotNull('expiration_date')
                ->whereDate('expiration_date', '<', today());
        } elseif ($expiry === 'expiring') {
            $query
                ->whereNotNull('expiration_date')
                ->whereBetween('expiration_date', [
                    today(),
                    today()->copy()->addDays(30),
                ]);
        } elseif ($expiry === 'no_expiry') {
            $query->whereNull('expiration_date');
        }

        return $query
            ->orderBy('name')
            ->orderBy('id')
            ->paginate((int) ($filters['per_page'] ?? 20))
            ->withQueryString();
    }

    public function show(
        int $tenantId,
        int $itemId
    ): InventoryItem {
        return $this->findItem($tenantId, $itemId);
    }

    public function createItem(
        int $tenantId,
        int $userId,
        array $data
    ): InventoryItem {
        return DB::transaction(function () use (
            $tenantId,
            $userId,
            $data
        ): InventoryItem {
            $this->lockTenant($tenantId);

            $this->assertActiveCategory(
                $tenantId,
                $data['category_id'] ?? null
            );

            $initialStock = $this->toMilli(
                $data['initial_stock'] ?? 0
            );

            unset($data['initial_stock']);

            $item = InventoryItem::create([
                ...$data,
                'tenant_id' => $tenantId,
                'code' => strtoupper(trim($data['code'])),
                'name' => trim($data['name']),
                'current_stock' => '0.000',
            ]);

            if ($initialStock > 0) {
                StockMovement::create([
                    'tenant_id' => $tenantId,
                    'inventory_item_id' => $item->id,
                    'type' => 'initial_stock',
                    'quantity' => $this->fromMilli($initialStock),
                    'unit_cost' => $item->unit_cost,
                    'reference' => 'Giacenza iniziale',
                    'notes' => 'Carico iniziale alla registrazione del prodotto.',
                    'occurred_at' => now(),
                    'created_by' => $userId,
                ]);

                $item->current_stock = $this->fromMilli($initialStock);
                $item->save();
            }

            return $this->findItem($tenantId, $item->id);
        }, 3);
    }

    public function updateItem(
        int $tenantId,
        int $itemId,
        array $data
    ): InventoryItem {
        return DB::transaction(function () use (
            $tenantId,
            $itemId,
            $data
        ): InventoryItem {
            $this->lockTenant($tenantId);

            $item = InventoryItem::query()
                ->where('tenant_id', $tenantId)
                ->whereKey($itemId)
                ->lockForUpdate()
                ->firstOrFail();

            if (array_key_exists('category_id', $data)) {
                $this->assertActiveCategory(
                    $tenantId,
                    $data['category_id']
                );
            }

            if (array_key_exists('code', $data)) {
                $data['code'] = strtoupper(trim($data['code']));
            }

            if (array_key_exists('name', $data)) {
                $data['name'] = trim($data['name']);
            }

            $item->fill($data);
            $item->save();

            return $this->findItem($tenantId, $item->id);
        }, 3);
    }

    public function setItemActive(
        int $tenantId,
        int $itemId,
        bool $isActive
    ): InventoryItem {
        $item = InventoryItem::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($itemId);

        $item->is_active = $isActive;
        $item->save();

        return $this->findItem($tenantId, $itemId);
    }

    private function findItem(
        int $tenantId,
        int $itemId
    ): InventoryItem {
        return InventoryItem::query()
            ->where('tenant_id', $tenantId)
            ->with('category:id,name')
            ->with([
                'movements' => fn ($query) => $query
                    ->with('creator:id,name')
                    ->orderByDesc('occurred_at')
                    ->orderByDesc('id')
                    ->limit(20),
            ])
            ->withCount('movements')
            ->findOrFail($itemId);
    }

    private function assertActiveCategory(
        int $tenantId,
        mixed $categoryId
    ): void {
        if ($categoryId === null || $categoryId === '') {
            return;
        }

        $category = InventoryCategory::query()
            ->where('tenant_id', $tenantId)
            ->whereKey($categoryId)
            ->where('is_active', true)
            ->lockForUpdate()
            ->first();

        if ($category === null) {
            throw ValidationException::withMessages([
                'category_id' => [
                    'La categoria selezionata non è attiva o non appartiene allo studio.',
                ],
            ]);
        }
    }

    private function lockTenant(int $tenantId): void
    {
        Tenant::query()
            ->whereKey($tenantId)
            ->lockForUpdate()
            ->firstOrFail();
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
