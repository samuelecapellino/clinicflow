<?php

namespace App\Services;

use App\Models\Treatment;
use App\Models\TreatmentCategory;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TreatmentCatalogService
{
    public function index(
        int $tenantId,
        array $filters
    ): LengthAwarePaginator {
        $query = Treatment::query()
            ->with('category:id,name,slug')
            ->where('tenant_id', $tenantId);

        if (! empty($filters['search'])) {
            $search = trim($filters['search']);

            $query->where(function ($builder) use ($search): void {
                $builder
                    ->where('code', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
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

        $query->orderBy('name')->orderBy('id');

        return $query
            ->paginate((int) ($filters['per_page'] ?? 20))
            ->withQueryString()
            ->through(fn (Treatment $item): array => $this->present($item));
    }

    public function categories(int $tenantId): array
    {
        return TreatmentCategory::query()
            ->where('tenant_id', $tenantId)
            ->orderBy('name')
            ->get()
            ->map(fn (TreatmentCategory $category): array => [
                'id' => $category->id,
                'name' => $category->name,
                'slug' => $category->slug,
                'description' => $category->description,
                'is_active' => $category->is_active,
                'treatments_count' => $category->treatments()->count(),
            ])
            ->all();
    }

    public function createCategory(
        int $tenantId,
        array $data
    ): TreatmentCategory {
        $slug = $this->uniqueCategorySlug(
            $tenantId,
            $data['name']
        );

        return TreatmentCategory::create([
            'tenant_id' => $tenantId,
            'name' => $data['name'],
            'slug' => $slug,
            'description' => $data['description'] ?? null,
            'is_active' => true,
        ]);
    }

    public function updateCategory(
        int $tenantId,
        int $categoryId,
        array $data
    ): TreatmentCategory {
        $category = TreatmentCategory::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($categoryId);

        if (array_key_exists('name', $data)) {
            $category->name = $data['name'];
            $category->slug = $this->uniqueCategorySlug(
                $tenantId,
                $data['name'],
                $category->id
            );
        }

        if (array_key_exists('description', $data)) {
            $category->description = $data['description'];
        }

        $category->save();

        return $category;
    }

    public function setCategoryActive(
        int $tenantId,
        int $categoryId,
        bool $isActive
    ): TreatmentCategory {
        $category = TreatmentCategory::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($categoryId);

        $category->is_active = $isActive;
        $category->save();

        return $category;
    }

    public function createTreatment(
        int $tenantId,
        array $data
    ): Treatment {
        $this->assertCategory($tenantId, $data['category_id'] ?? null);

        $treatment = Treatment::create([
            'tenant_id' => $tenantId,
            'category_id' => $data['category_id'] ?? null,
            'code' => strtoupper(trim($data['code'])),
            'name' => trim($data['name']),
            'description' => $data['description'] ?? null,
            'duration_minutes' => $data['duration_minutes'],
            'price' => $data['price'],
            'is_active' => true,
        ]);

        return $treatment->load('category:id,name,slug');
    }

    public function updateTreatment(
        int $tenantId,
        int $treatmentId,
        array $data
    ): Treatment {
        $treatment = Treatment::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($treatmentId);

        if (array_key_exists('category_id', $data)) {
            $this->assertCategory($tenantId, $data['category_id']);
        }

        if (array_key_exists('code', $data)) {
            $data['code'] = strtoupper(trim($data['code']));
        }

        if (array_key_exists('name', $data)) {
            $data['name'] = trim($data['name']);
        }

        $treatment->fill($data);
        $treatment->save();

        return $treatment->load('category:id,name,slug');
    }

    public function setTreatmentActive(
        int $tenantId,
        int $treatmentId,
        bool $isActive
    ): Treatment {
        $treatment = Treatment::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($treatmentId);

        $treatment->is_active = $isActive;
        $treatment->save();

        return $treatment->load('category:id,name,slug');
    }

    private function assertCategory(
        int $tenantId,
        mixed $categoryId
    ): void {
        if ($categoryId === null || $categoryId === '') {
            return;
        }

        $exists = TreatmentCategory::query()
            ->where('tenant_id', $tenantId)
            ->where('id', $categoryId)
            ->where('is_active', true)
            ->exists();

        if (! $exists) {
            throw ValidationException::withMessages([
                'category_id' => [
                    'La categoria selezionata non è attiva nello studio.',
                ],
            ]);
        }
    }

    private function uniqueCategorySlug(
        int $tenantId,
        string $name,
        ?int $ignoreId = null
    ): string {
        $base = Str::slug($name);

        if ($base === '') {
            throw ValidationException::withMessages([
                'name' => [
                    'Il nome della categoria deve contenere almeno una lettera o un numero.',
                ],
            ]);
        }

        $slug = $base;
        $suffix = 2;

        while (
            TreatmentCategory::query()
                ->where('tenant_id', $tenantId)
                ->where('slug', $slug)
                ->when(
                    $ignoreId !== null,
                    fn ($query) => $query->where('id', '!=', $ignoreId)
                )
                ->exists()
        ) {
            $slug = $base . '-' . $suffix++;
        }

        return $slug;
    }

    private function present(Treatment $item): array
    {
        return [
            'id' => $item->id,
            'category_id' => $item->category_id,
            'category_name' => $item->category?->name,
            'code' => $item->code,
            'name' => $item->name,
            'description' => $item->description,
            'duration_minutes' => $item->duration_minutes,
            'price' => $item->price,
            'is_active' => $item->is_active,
            'created_at' => $item->created_at?->toIso8601String(),
            'updated_at' => $item->updated_at?->toIso8601String(),
        ];
    }
}