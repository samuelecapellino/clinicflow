<?php

namespace App\Services;

use App\Models\Odontogram;
use App\Models\Patient;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class OdontogramService
{
    public const TOOTH_CODES = [
        11, 12, 13, 14, 15, 16, 17, 18,
        21, 22, 23, 24, 25, 26, 27, 28,
        31, 32, 33, 34, 35, 36, 37, 38,
        41, 42, 43, 44, 45, 46, 47, 48,

        51, 52, 53, 54, 55,
        61, 62, 63, 64, 65,
        71, 72, 73, 74, 75,
        81, 82, 83, 84, 85,
    ];

    public function paginate(
        Patient $patient,
        int $perPage
    ): LengthAwarePaginator {
        return Odontogram::query()
            ->where('tenant_id', $patient->tenant_id)
            ->where('patient_id', $patient->id)
            ->with('creator:id,name')
            ->orderByDesc('recorded_at')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->through(
                fn (Odontogram $odontogram): array =>
                    $this->listItem($odontogram)
            );
    }

    public function find(
        Patient $patient,
        int $odontogramId
    ): Odontogram {
        return Odontogram::query()
            ->where('tenant_id', $patient->tenant_id)
            ->where('patient_id', $patient->id)
            ->with('creator:id,name')
            ->findOrFail($odontogramId);
    }

    /**
     * Every save creates an immutable historical snapshot.
     */
    public function create(
        Patient $patient,
        User $user,
        array $data
    ): Odontogram {
        return Odontogram::create([
            'tenant_id' => $patient->tenant_id,
            'patient_id' => $patient->id,
            'chart_data' => $data['chart_data'],
            'schema_version' => 1,
            'recorded_at' => $data['recorded_at'] ?? now(),
            'notes' => $data['notes'] ?? null,
            'created_by' => $user->id,
        ])->load('creator:id,name');
    }

    private function listItem(Odontogram $odontogram): array
    {
        return [
            'id' => $odontogram->id,
            'schema_version' => $odontogram->schema_version,
            'recorded_at' => $odontogram->recorded_at?->toIso8601String(),
            'notes' => $odontogram->notes,
            'created_by' => $odontogram->created_by,
            'creator_name' => $odontogram->creator?->name,
            'created_at' => $odontogram->created_at?->toIso8601String(),
        ];
    }

    public function presentDetail(Odontogram $odontogram): array
    {
        return [
            'id' => $odontogram->id,
            'patient_id' => $odontogram->patient_id,
            'chart_data' => $odontogram->chart_data,
            'schema_version' => $odontogram->schema_version,
            'recorded_at' => $odontogram->recorded_at?->toIso8601String(),
            'notes' => $odontogram->notes,
            'created_by' => $odontogram->created_by,
            'creator_name' => $odontogram->creator?->name,
            'created_at' => $odontogram->created_at?->toIso8601String(),
        ];
    }
}