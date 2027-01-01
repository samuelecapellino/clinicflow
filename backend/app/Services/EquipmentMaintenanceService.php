<?php

namespace App\Services;

use App\Models\Equipment;
use App\Models\EquipmentMaintenance;
use App\Models\Tenant;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class EquipmentMaintenanceService
{
    /**
     * Retrieve maintenance records belonging to the active tenant.
     */
    public function index(
        int $tenantId,
        array $filters
    ): LengthAwarePaginator {
        $query = EquipmentMaintenance::query()
            ->where('tenant_id', $tenantId)
            ->with([
                'equipment:id,tenant_id,room_id,code,name',
                'equipment.room:id,name',
                'creator:id,name',
            ]);

        if (($filters['status'] ?? 'all') !== 'all') {
            $query->where('status', $filters['status']);
        }

        if (($filters['type'] ?? 'all') !== 'all') {
            $query->where('type', $filters['type']);
        }

        if (! empty($filters['equipment_id'])) {
            $query->where('equipment_id', $filters['equipment_id']);
        }

        return $query
            ->orderByDesc('start_at')
            ->paginate($filters['per_page'] ?? 20);
    }

    /**
     * Retrieve one maintenance record.
     */
    public function show(
        int $tenantId,
        int $maintenanceId
    ): EquipmentMaintenance {
        return $this->findMaintenance($tenantId, $maintenanceId);
    }

    /**
     * Register a new maintenance or breakdown.
     */
    public function store(
        int $tenantId,
        int $actorId,
        array $data
    ): EquipmentMaintenance {
        return DB::transaction(function () use (
            $tenantId,
            $actorId,
            $data
        ): EquipmentMaintenance {
            $tenant = $this->lockTenant($tenantId);

            $equipment = $this->lockEquipment(
                $tenantId,
                (int) $data['equipment_id']
            );

            if ($equipment->status === 'retired') {
                $this->validationError(
                    'equipment_id',
                    'Non è possibile pianificare interventi su un’attrezzatura ritirata.'
                );
            }

            $period = $this->resolvePeriod($tenant, $data);

            $status = $data['type'] === 'breakdown'
                ? 'reported'
                : 'scheduled';

            if ($status === 'scheduled' && $period['end_utc'] === null) {
                $this->validationError(
                    'end_at',
                    'Una manutenzione programmata deve avere una data di fine.'
                );
            }

            $this->assertNoConflicts(
                $tenantId,
                $equipment->id,
                $period['start_utc'],
                $period['end_utc'],
                $status
            );

            $maintenance = EquipmentMaintenance::create([
                'tenant_id' => $tenantId,
                'equipment_id' => $equipment->id,
                'type' => $data['type'],
                'status' => $status,
                'title' => $data['title'],
                'description' => $data['description'] ?? null,
                'start_at' => $period['start_utc'],
                'end_at' => $period['end_utc'],
                'reported_at' => $status === 'reported'
                    ? now()->utc()
                    : null,
                'technician_name' => $data['technician_name'] ?? null,
                'vendor_name' => $data['vendor_name'] ?? null,
                'cost' => $data['cost'] ?? null,
                'created_by' => $actorId,
            ]);

            if ($status === 'reported') {
                $equipment->update([
                    'status' => 'out_of_service',
                ]);
            }

            return $this->findMaintenance(
                $tenantId,
                $maintenance->id
            );
        }, 3);
    }

    /**
     * Update a reported or scheduled maintenance record.
     *
     * Completed and cancelled records remain immutable.
     */
    public function update(
        int $tenantId,
        int $maintenanceId,
        array $data
    ): EquipmentMaintenance {
        return DB::transaction(function () use (
            $tenantId,
            $maintenanceId,
            $data
        ): EquipmentMaintenance {
            $tenant = $this->lockTenant($tenantId);

            $existing = EquipmentMaintenance::query()
                ->where('tenant_id', $tenantId)
                ->whereKey($maintenanceId)
                ->firstOrFail();

            $equipment = $this->lockEquipment(
                $tenantId,
                (int) $existing->equipment_id
            );

            $maintenance = EquipmentMaintenance::query()
                ->where('tenant_id', $tenantId)
                ->where('equipment_id', $equipment->id)
                ->whereKey($maintenanceId)
                ->lockForUpdate()
                ->firstOrFail();

            if (! in_array($maintenance->status, [
                'reported',
                'scheduled',
            ], true)) {
                $this->validationError(
                    'maintenance',
                    'È possibile modificare soltanto interventi segnalati o programmati.'
                );
            }

            $period = $this->resolvePeriod($tenant, $data);

            if (
                $maintenance->status === 'scheduled'
                && $period['end_utc'] === null
            ) {
                $this->validationError(
                    'end_at',
                    'Una manutenzione programmata deve avere una data di fine.'
                );
            }

            $this->assertNoConflicts(
                $tenantId,
                $equipment->id,
                $period['start_utc'],
                $period['end_utc'],
                $maintenance->status,
                $maintenance->id
            );

            $maintenance->fill([
                'title' => $data['title'],
                'description' => $data['description'] ?? null,
                'start_at' => $period['start_utc'],
                'end_at' => $period['end_utc'],
                'technician_name' => $data['technician_name'] ?? null,
                'vendor_name' => $data['vendor_name'] ?? null,
                'cost' => $data['cost'] ?? null,
            ]);

            $maintenance->save();

            return $this->findMaintenance(
                $tenantId,
                $maintenance->id
            );
        }, 3);
    }

    /**
     * Move a maintenance record through its allowed states.
     */
    public function updateStatus(
        int $tenantId,
        int $maintenanceId,
        string $newStatus
    ): EquipmentMaintenance {
        return DB::transaction(function () use (
            $tenantId,
            $maintenanceId,
            $newStatus
        ): EquipmentMaintenance {
            $this->lockTenant($tenantId);

            $existing = EquipmentMaintenance::query()
                ->where('tenant_id', $tenantId)
                ->whereKey($maintenanceId)
                ->firstOrFail();

            $equipment = $this->lockEquipment(
                $tenantId,
                (int) $existing->equipment_id
            );

            $maintenance = EquipmentMaintenance::query()
                ->where('tenant_id', $tenantId)
                ->where('equipment_id', $equipment->id)
                ->whereKey($maintenanceId)
                ->lockForUpdate()
                ->firstOrFail();

            $transitions = [
                'reported' => [
                    'scheduled',
                    'in_progress',
                    'completed',
                    'cancelled',
                ],
                'scheduled' => [
                    'in_progress',
                    'completed',
                    'cancelled',
                ],
                'in_progress' => [
                    'completed',
                    'cancelled',
                ],
                'completed' => [],
                'cancelled' => [],
            ];

            $allowed = $transitions[$maintenance->status] ?? [];

            if (! in_array($newStatus, $allowed, true)) {
                $this->validationError(
                    'status',
                    'Il passaggio di stato richiesto non è consentito.'
                );
            }

            if (in_array($newStatus, [
                'scheduled',
                'in_progress',
            ], true)) {
                if (
                    $newStatus === 'scheduled'
                    && $maintenance->end_at === null
                ) {
                    $this->validationError(
                        'end_at',
                        'Per programmare l’intervento è necessario indicare una data di fine.'
                    );
                }

                $this->assertNoConflicts(
                    $tenantId,
                    $equipment->id,
                    $maintenance->start_at->toDateTimeString(),
                    $maintenance->end_at?->toDateTimeString(),
                    $newStatus,
                    $maintenance->id
                );
            }

            $maintenance->status = $newStatus;

            if ($newStatus === 'completed') {
                $maintenance->completed_at = now()->utc();
            }

            $maintenance->save();

            if ($newStatus === 'in_progress') {
                $equipment->update([
                    'status' => $maintenance->type === 'breakdown'
                        ? 'out_of_service'
                        : 'maintenance',
                ]);
            }

            return $this->findMaintenance(
                $tenantId,
                $maintenance->id
            );
        }, 3);
    }

    /**
     * Lock and retrieve the active tenant.
     */
    private function lockTenant(int $tenantId): Tenant
    {
        return Tenant::query()
            ->whereKey($tenantId)
            ->lockForUpdate()
            ->firstOrFail();
    }

    /**
     * Lock and validate equipment.
     */
    private function lockEquipment(
        int $tenantId,
        int $equipmentId
    ): Equipment {
        return Equipment::query()
            ->where('tenant_id', $tenantId)
            ->whereKey($equipmentId)
            ->lockForUpdate()
            ->firstOrFail();
    }

    /**
     * Convert studio-local maintenance dates to UTC.
     *
     * Maintenance can span multiple days.
     *
     * @return array{start_utc: string, end_utc: ?string}
     */
    private function resolvePeriod(
        Tenant $tenant,
        array $data
    ): array {
        $timezone = $tenant->timezone ?: config('app.timezone');

        $start = CarbonImmutable::createFromFormat(
            '!Y-m-d H:i:s',
            $data['start_at'],
            $timezone
        );

        $end = ! empty($data['end_at'])
            ? CarbonImmutable::createFromFormat(
                '!Y-m-d H:i:s',
                $data['end_at'],
                $timezone
            )
            : null;

        if (
            ! $start instanceof CarbonImmutable
            || ($end !== null && ! $end instanceof CarbonImmutable)
        ) {
            $this->validationError(
                'start_at',
                'La data o l’orario dell’intervento non sono validi.'
            );
        }

        if ($end !== null && ! $end->greaterThan($start)) {
            $this->validationError(
                'end_at',
                'La fine dell’intervento deve essere successiva all’inizio.'
            );
        }

        return [
            'start_utc' => $start->utc()->toDateTimeString(),
            'end_utc' => $end?->utc()->toDateTimeString(),
        ];
    }

    /**
     * Prevent overlapping maintenance on the same equipment.
     *
     * Reported and in-progress issues are considered open-ended.
     * Scheduled interventions use their actual time interval.
     */
   /**
 * Prevent incompatible maintenance periods and scheduled appointment conflicts.
 */
private function assertNoConflicts(
    int $tenantId,
    int $equipmentId,
    string $startUtc,
    ?string $endUtc,
    string $candidateStatus,
    ?int $ignoreMaintenanceId = null
): void {
    $maintenanceConflict = EquipmentMaintenance::query()
        ->where('tenant_id', $tenantId)
        ->where('equipment_id', $equipmentId)
        ->whereIn('status', [
            'reported',
            'scheduled',
            'in_progress',
        ])
        ->when(
            $ignoreMaintenanceId !== null,
            fn ($query) => $query->where(
                'id',
                '<>',
                $ignoreMaintenanceId
            )
        )
        ->where(function ($query) use (
            $startUtc,
            $endUtc
        ) {
            // Reported and in-progress interventions are open-ended.
            $query->where(function ($open) use ($endUtc) {
                $open
                    ->whereIn('status', [
                        'reported',
                        'in_progress',
                    ])
                    ->when(
                        $endUtc !== null,
                        fn ($builder) => $builder->where(
                            'start_at',
                            '<',
                            $endUtc
                        )
                    );
            });

            // Scheduled interventions use their actual time interval.
            $query->orWhere(function ($scheduled) use (
                $startUtc,
                $endUtc
            ) {
                $scheduled
                    ->where('status', 'scheduled')
                    ->where(function ($period) use ($endUtc) {
                        if ($endUtc !== null) {
                            $period->where(
                                'start_at',
                                '<',
                                $endUtc
                            );
                        }
                    })
                    ->where(function ($period) use ($startUtc) {
                        $period
                            ->whereNull('end_at')
                            ->orWhere('end_at', '>', $startUtc);
                    });
            });
        })
        ->exists();

    if ($maintenanceConflict) {
        $this->validationError(
            'start_at',
            'L’attrezzatura ha già un intervento attivo o programmato in un intervallo incompatibile.'
        );
    }

    /*
     * A reported breakdown is a real-world event and must be recorded
     * even if appointments already exist. Starting a repair must also
     * remain possible. The appointment check therefore applies only
     * when creating or scheduling a planned intervention.
     */
    if ($candidateStatus !== 'scheduled' || $endUtc === null) {
        return;
    }

    $appointmentConflict = DB::table('appointment_equipment as ae')
        ->join('appointments as a', function ($join) {
            $join->on('a.id', '=', 'ae.appointment_id')
                ->on('a.tenant_id', '=', 'ae.tenant_id');
        })
        ->where('ae.tenant_id', $tenantId)
        ->where('ae.equipment_id', $equipmentId)
        ->whereNotIn('a.status', [
            'cancelled',
            'no_show',
        ])
        ->where('a.start_at', '<', $endUtc)
        ->where('a.end_at', '>', $startUtc)
        ->exists();

    if ($appointmentConflict) {
        $this->validationError(
            'start_at',
            'Non è possibile programmare questa manutenzione: l’attrezzatura è già assegnata a un appuntamento nell’intervallo selezionato.'
        );
    }
}

    /**
     * Retrieve a maintenance record with related information.
     */
    private function findMaintenance(
        int $tenantId,
        int $maintenanceId
    ): EquipmentMaintenance {
        return EquipmentMaintenance::query()
            ->where('tenant_id', $tenantId)
            ->with([
                'equipment:id,tenant_id,room_id,code,name,status',
                'equipment.room:id,name',
                'creator:id,name',
            ])
            ->findOrFail($maintenanceId);
    }

    /**
     * Throw a field-specific validation error.
     */
    private function validationError(
        string $field,
        string $message
    ): never {
        throw ValidationException::withMessages([
            $field => [$message],
        ]);
    }
}