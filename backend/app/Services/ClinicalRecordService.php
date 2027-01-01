<?php

namespace App\Services;

use App\Models\ClinicalRecord;
use App\Models\Patient;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

class ClinicalRecordService
{
    /**
     * Paginate clinical records belonging to a patient.
     */
    public function paginate(
        Patient $patient,
        ?string $recordType,
        int $perPage
    ): LengthAwarePaginator {
        return ClinicalRecord::query()
            ->where('tenant_id', $patient->tenant_id)
            ->where('patient_id', $patient->id)
            ->with('creator:id,name')
            ->when(
                $recordType !== null,
                fn ($query) => $query->where(
                    'record_type',
                    $recordType
                )
            )
            ->orderByDesc('recorded_at')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->through(
                fn (ClinicalRecord $record): array =>
                    $this->listItem($record)
            );
    }

    /**
     * Find one clinical record within the patient and tenant scope.
     */
    public function find(
        Patient $patient,
        int $recordId
    ): ClinicalRecord {
        return ClinicalRecord::query()
            ->where('tenant_id', $patient->tenant_id)
            ->where('patient_id', $patient->id)
            ->with('creator:id,name')
            ->findOrFail($recordId);
    }

    /**
     * Create a clinical record.
     */
    public function create(
        Patient $patient,
        User $user,
        array $data
    ): ClinicalRecord {
        $record = new ClinicalRecord();

        $record->fill([
            'record_type' => $data['record_type'],
            'recorded_at' => $data['recorded_at'] ?? now(),
            'title' => $data['title'] ?? null,
            'anamnesis' => $data['anamnesis'] ?? null,
            'diagnosis' => $data['diagnosis'] ?? null,
            'notes' => $data['notes'] ?? null,
            'clinical_findings' => $data['clinical_findings'] ?? null,
        ]);

        $record->tenant_id = $patient->tenant_id;
        $record->patient_id = $patient->id;
        $record->created_by = $user->id;

        $record->save();

        return $record->load('creator:id,name');
    }

    /**
     * Update a clinical record while locking its database row.
     */
    public function update(
        Patient $patient,
        int $recordId,
        array $data
    ): ClinicalRecord {
        return DB::transaction(function () use (
            $patient,
            $recordId,
            $data
        ): ClinicalRecord {
            $record = ClinicalRecord::query()
                ->where('tenant_id', $patient->tenant_id)
                ->where('patient_id', $patient->id)
                ->lockForUpdate()
                ->findOrFail($recordId);

            $record->fill($data);
            $record->save();

            return $record->load('creator:id,name');
        });
    }

    /**
     * Return the limited information used in the directory.
     * Clinical contents are deliberately excluded.
     */
    private function listItem(ClinicalRecord $record): array
    {
        return [
            'id' => $record->id,
            'record_type' => $record->record_type,
            'title' => $record->title,
            'recorded_at' => $record->recorded_at?->toIso8601String(),
            'created_by' => $record->created_by,
            'creator_name' => $record->creator?->name,
            'created_at' => $record->created_at?->toIso8601String(),
        ];
    }

    /**
     * Return the complete clinical record for an authorized detail view.
     */
    public function presentDetail(ClinicalRecord $record): array
    {
        return [
            'id' => $record->id,
            'patient_id' => $record->patient_id,
            'record_type' => $record->record_type,
            'title' => $record->title,
            'recorded_at' => $record->recorded_at?->toIso8601String(),
            'anamnesis' => $record->anamnesis,
            'diagnosis' => $record->diagnosis,
            'notes' => $record->notes,
            'clinical_findings' => $record->clinical_findings,
            'created_by' => $record->created_by,
            'creator_name' => $record->creator?->name,
            'created_at' => $record->created_at?->toIso8601String(),
            'updated_at' => $record->updated_at?->toIso8601String(),
        ];
    }
}