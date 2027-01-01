<?php

namespace App\Services;

use App\Models\Dentist;
use App\Models\Patient;
use App\Models\PatientTreatment;
use App\Models\TenantUser;
use App\Models\Treatment;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use App\Models\TreatmentPlan;
class PatientTreatmentService
{
    private const TRANSITIONS = [
        'planned' => [
            'approved',
            'cancelled',
            'on_hold',
        ],
        'approved' => [
            'in_progress',
            'cancelled',
            'on_hold',
        ],
        'in_progress' => [
            'completed',
            'on_hold',
        ],
        'on_hold' => [
            'planned',
            'approved',
            'in_progress',
            'cancelled',
        ],
        'completed' => [],
        'cancelled' => [],
    ];

    public function __construct(
        private readonly ClinicalAccessService $access
    ) {
    }

    public function paginate(
        Patient $patient,
        int $perPage
    ): LengthAwarePaginator {
        return PatientTreatment::query()
            ->where('tenant_id', $patient->tenant_id)
            ->where('patient_id', $patient->id)
            ->with([
                'treatment:id,code,name',
                'dentist.tenantUser.user:id,name',
                'creator:id,name',
            ])
            ->orderByDesc('created_at')
            ->paginate($perPage)
            ->through(
                fn (PatientTreatment $item): array =>
                    $this->present($item)
            );
    }

    public function find(
        Patient $patient,
        int $treatmentId
    ): PatientTreatment {
        return PatientTreatment::query()
            ->where('tenant_id', $patient->tenant_id)
            ->where('patient_id', $patient->id)
            ->with([
                'treatment:id,code,name',
                'dentist.tenantUser.user:id,name',
                'creator:id,name',
            ])
            ->findOrFail($treatmentId);
    }

    public function create(
        Patient $patient,
        TenantUser $membership,
        User $user,
        array $data
    ): PatientTreatment {
        $catalogTreatment = Treatment::query()
            ->where('tenant_id', $patient->tenant_id)
            ->where('is_active', true)
            ->findOrFail($data['treatment_id']);

        $dentistId = $this->resolveDentist(
            $membership,
            $data['dentist_id'] ?? null
        );

        $quantity = (int) $data['quantity'];

        $duration = (int) $catalogTreatment->duration_minutes
            * $quantity;

        if ($duration > 65535) {
            throw ValidationException::withMessages([
                'quantity' => [
                    'La durata complessiva supera il limite consentito.',
                ],
            ]);
        }

        $unitPriceCents = (int) round(
            (float) $catalogTreatment->price * 100
        );

        $totalPrice = number_format(
            ($unitPriceCents * $quantity) / 100,
            2,
            '.',
            ''
        );

        $item = PatientTreatment::create([
            'tenant_id' => $patient->tenant_id,
            'patient_id' => $patient->id,
            'treatment_id' => $catalogTreatment->id,
            'dentist_id' => $dentistId,
            'name' => $catalogTreatment->name,
            'description' => $data['description']
                ?? $catalogTreatment->description,
            'quantity' => $quantity,
            'duration_minutes' => $duration,
            'unit_price' => $catalogTreatment->price,
            'total_price' => $totalPrice,
            'status' => 'planned',
            'planned_date' => $data['planned_date'] ?? null,
            'clinical_notes' => $data['clinical_notes'] ?? null,
            'created_by' => $user->id,
        ]);

        return $item->load([
            'treatment:id,code,name',
            'dentist.tenantUser.user:id,name',
            'creator:id,name',
        ]);
    }

    public function update(
        Patient $patient,
        int $treatmentId,
        array $data
    ): PatientTreatment {
        return DB::transaction(function () use (
            $patient,
            $treatmentId,
            $data
        ): PatientTreatment {
            $item = PatientTreatment::query()
                ->where('tenant_id', $patient->tenant_id)
                ->where('patient_id', $patient->id)
                ->lockForUpdate()
                ->findOrFail($treatmentId);

            if (isset($data['status'])) {
                $currentStatus = $item->status;
                $nextStatus = $data['status'];

                if (
                    $currentStatus !== $nextStatus
                    && ! in_array(
                        $nextStatus,
                        self::TRANSITIONS[$currentStatus] ?? [],
                        true
                    )
                ) {
                    throw ValidationException::withMessages([
                        'status' => [
                            "Transizione non consentita da {$currentStatus} a {$nextStatus}.",
                        ],
                    ]);
                }

                if (
                    $nextStatus === 'in_progress'
                    && $item->started_at === null
                ) {
                    $item->started_at = now();
                }

                if ($nextStatus === 'completed') {
                    $item->completed_at = now();
                }

                $item->status = $nextStatus;
            }

            if (array_key_exists('planned_date', $data)) {
                $item->planned_date = $data['planned_date'];
            }

            if (array_key_exists('description', $data)) {
                $item->description = $data['description'];
            }

            if (array_key_exists('clinical_notes', $data)) {
                $item->clinical_notes = $data['clinical_notes'];
            }

            $item->save();

$this->syncTreatmentPlanStatus($item);

return $item->load([
    'treatment:id,code,name',
    'dentist.tenantUser.user:id,name',
    'creator:id,name',
]);
        });
    }

    private function syncTreatmentPlanStatus(
    PatientTreatment $item
): void {
    if ($item->treatment_plan_id === null) {
        return;
    }

    $plan = TreatmentPlan::query()
        ->where('tenant_id', $item->tenant_id)
        ->where('patient_id', $item->patient_id)
        ->lockForUpdate()
        ->find($item->treatment_plan_id);

    if ($plan === null) {
        return;
    }

    // I piani già conclusi o annullati non vengono modificati.
    if (in_array($plan->status, ['completed', 'cancelled'], true)) {
        return;
    }

    $now = now();

    // Una prestazione avviata porta il piano in lavorazione,
    // ma soltanto se il piano è già approvato o in pausa.
    if (
        $item->status === 'in_progress'
        && in_array($plan->status, ['approved', 'on_hold'], true)
    ) {
        $plan->status = 'in_progress';
        $plan->started_at ??= $now;
        $plan->save();

        return;
    }

    // Il piano si completa soltanto quando tutte le prestazioni
    // collegate risultano completate.
    if (
        $plan->status === 'in_progress'
        && $item->status === 'completed'
    ) {
        $hasIncompleteItems = $plan->items()
            ->where('status', '!=', 'completed')
            ->exists();

        $hasItems = $plan->items()->exists();

        if ($hasItems && ! $hasIncompleteItems) {
            $plan->status = 'completed';
            $plan->completed_at = $now;
            $plan->save();
        }
    }
}

    private function resolveDentist(
        TenantUser $membership,
        mixed $requestedDentistId
    ): ?int {
        $professionalDentistId = $this->access
            ->professionalDentistId($membership);

        if ($professionalDentistId !== null) {
            if (
                $requestedDentistId !== null
                && (int) $requestedDentistId !== $professionalDentistId
            ) {
                throw ValidationException::withMessages([
                    'dentist_id' => [
                        'Puoi assegnare soltanto il tuo profilo professionale.',
                    ],
                ]);
            }

            return $professionalDentistId;
        }

        if ($requestedDentistId === null || $requestedDentistId === '') {
            return null;
        }

        $exists = Dentist::query()
            ->where('tenant_id', $membership->tenant_id)
            ->where('id', $requestedDentistId)
            ->where('is_active', true)
            ->exists();

        if (! $exists) {
            throw ValidationException::withMessages([
                'dentist_id' => [
                    'Il professionista selezionato non è attivo nello studio.',
                ],
            ]);
        }

        return (int) $requestedDentistId;
    }

    private function present(PatientTreatment $item): array
    {
        return [
            'id' => $item->id,
            'patient_id' => $item->patient_id,
            'treatment_id' => $item->treatment_id,
            'catalog_code' => $item->treatment?->code,
            'name' => $item->name,
            'description' => $item->description,
            'dentist_id' => $item->dentist_id,
            'dentist_name' => $item->dentist?->tenantUser?->user?->name,
            'quantity' => $item->quantity,
            'duration_minutes' => $item->duration_minutes,
            'unit_price' => $item->unit_price,
            'total_price' => $item->total_price,
            'status' => $item->status,
            'planned_date' => $item->planned_date?->toDateString(),
            'started_at' => $item->started_at?->toIso8601String(),
            'completed_at' => $item->completed_at?->toIso8601String(),
            'clinical_notes' => $item->clinical_notes,
            'created_by' => $item->created_by,
            'creator_name' => $item->creator?->name,
            'created_at' => $item->created_at?->toIso8601String(),
            'updated_at' => $item->updated_at?->toIso8601String(),
        ];
    }
}