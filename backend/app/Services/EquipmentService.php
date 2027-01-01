<?php

namespace App\Services;

use App\Models\Equipment;
use App\Models\Room;
use App\Models\Tenant;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class EquipmentService
{
    /**
     * Retrieve the equipment directory for the active tenant.
     */
    public function index(
        int $tenantId,
        array $filters
    ): LengthAwarePaginator {
        $query = Equipment::query()
            ->where('tenant_id', $tenantId)
            ->with('room:id,name,code')
            ->withCount('appointments')
            ->withCount([
                'appointments as upcoming_appointments_count' =>
                    fn ($builder) => $builder
                        ->whereIn('status', [
                            'scheduled',
                            'confirmed',
                            'checked_in',
                            'in_progress',
                        ])
                        ->where('end_at', '>', now()),
            ])
            ->withCount([
                'maintenances as active_maintenances_count' =>
                    fn ($builder) => $builder->whereIn('status', [
                        'reported',
                        'scheduled',
                        'in_progress',
                    ]),
            ]);

        if (! empty($filters['search'])) {
            $search = trim($filters['search']);

            $query->where(function ($builder) use ($search) {
                $builder
                    ->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('category', 'like', "%{$search}%")
                    ->orWhere('brand', 'like', "%{$search}%")
                    ->orWhere('model', 'like', "%{$search}%")
                    ->orWhere('serial_number', 'like', "%{$search}%");
            });
        }

        if (($filters['status'] ?? 'all') !== 'all') {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['category'])) {
            $query->where('category', $filters['category']);
        }

        if (array_key_exists('room_id', $filters)
            && $filters['room_id'] !== null) {
            $query->where('room_id', $filters['room_id']);
        }

        return $query
            ->orderBy('name')
            ->paginate($filters['per_page'] ?? 20);
    }

    /**
     * Retrieve one equipment record belonging to the tenant.
     */
    public function show(
        int $tenantId,
        int $equipmentId
    ): Equipment {
        return $this->findEquipment($tenantId, $equipmentId);
    }

    /**
     * Register new equipment.
     */
    public function store(
        int $tenantId,
        array $data
    ): Equipment {
        return DB::transaction(function () use (
            $tenantId,
            $data
        ): Equipment {
            $this->lockTenant($tenantId);

            $this->lockRoom(
                $tenantId,
                isset($data['room_id'])
                    ? (int) $data['room_id']
                    : null
            );

            $equipment = Equipment::create([
                ...$data,
                'tenant_id' => $tenantId,
                'status' => 'operational',
            ]);

            return $this->findEquipment(
                $tenantId,
                $equipment->id
            );
        }, 3);
    }

    /**
     * Update equipment information.
     *
     * Equipment assigned to future appointments cannot be moved
     * to another room.
     */
    public function update(
        int $tenantId,
        int $equipmentId,
        array $data
    ): Equipment {
        return DB::transaction(function () use (
            $tenantId,
            $equipmentId,
            $data
        ): Equipment {
            $this->lockTenant($tenantId);

            $equipment = Equipment::query()
                ->where('tenant_id', $tenantId)
                ->whereKey($equipmentId)
                ->lockForUpdate()
                ->firstOrFail();

            $targetRoomId = array_key_exists('room_id', $data)
                ? $data['room_id']
                : $equipment->room_id;

            $targetRoomId = $targetRoomId !== null
                ? (int) $targetRoomId
                : null;

            $currentRoomId = $equipment->room_id !== null
                ? (int) $equipment->room_id
                : null;

            if ($targetRoomId !== $currentRoomId) {
                $hasUpcomingAppointments = $this
                    ->hasUpcomingAppointments($equipment);

                if ($hasUpcomingAppointments) {
                    $this->validationError(
                        'room_id',
                        'Non è possibile spostare un’attrezzatura già assegnata ad appuntamenti futuri.'
                    );
                }
            }

            $this->lockRoom($tenantId, $targetRoomId);

            $equipment->fill($data);
            $equipment->save();

            return $this->findEquipment(
                $tenantId,
                $equipment->id
            );
        }, 3);
    }

    /**
     * Update the operational status of equipment.
     *
     * The maintenance status is managed by maintenance operations
     * and cannot be assigned manually through this endpoint.
     */
    public function updateStatus(
        int $tenantId,
        int $equipmentId,
        string $newStatus
    ): Equipment {
        return DB::transaction(function () use (
            $tenantId,
            $equipmentId,
            $newStatus
        ): Equipment {
            $this->lockTenant($tenantId);

            $equipment = Equipment::query()
                ->where('tenant_id', $tenantId)
                ->whereKey($equipmentId)
                ->lockForUpdate()
                ->firstOrFail();

            if ($equipment->status === $newStatus) {
                return $this->findEquipment(
                    $tenantId,
                    $equipment->id
                );
            }

            if ($equipment->status === 'retired') {
                $this->validationError(
                    'status',
                    'Un’attrezzatura ritirata non può essere riattivata.'
                );
            }

            $hasActiveMaintenance = $equipment->maintenances()
                ->whereIn('status', [
                    'reported',
                    'scheduled',
                    'in_progress',
                ])
                ->exists();

            if ($hasActiveMaintenance) {
                $this->validationError(
                    'status',
                    'Non è possibile modificare manualmente lo stato mentre è presente una manutenzione attiva.'
                );
            }

            if ($newStatus === 'operational') {
                $equipment->status = 'operational';
                $equipment->save();

                return $this->findEquipment(
                    $tenantId,
                    $equipment->id
                );
            }

            $hasUpcomingAppointments = $this
                ->hasUpcomingAppointments($equipment);

            if ($hasUpcomingAppointments) {
                $this->validationError(
                    'status',
                    'Non è possibile rendere indisponibile un’attrezzatura assegnata ad appuntamenti futuri.'
                );
            }

            $equipment->status = $newStatus;
            $equipment->save();

            return $this->findEquipment(
                $tenantId,
                $equipment->id
            );
        }, 3);
    }

    /**
     * Retrieve equipment with its related information and counts.
     */
    private function findEquipment(
        int $tenantId,
        int $equipmentId
    ): Equipment {
        return Equipment::query()
            ->where('tenant_id', $tenantId)
            ->with('room:id,name,code')
            ->withCount('appointments')
            ->withCount([
                'appointments as upcoming_appointments_count' =>
                    fn ($builder) => $builder
                        ->whereIn('status', [
                            'scheduled',
                            'confirmed',
                            'checked_in',
                            'in_progress',
                        ])
                        ->where('end_at', '>', now()),
            ])
            ->withCount([
                'maintenances as active_maintenances_count' =>
                    fn ($builder) => $builder->whereIn('status', [
                        'reported',
                        'scheduled',
                        'in_progress',
                    ]),
            ])
            ->findOrFail($equipmentId);
    }

    /**
     * Lock the tenant before changing its resources.
     */
    private function lockTenant(int $tenantId): void
    {
        Tenant::query()
            ->whereKey($tenantId)
            ->lockForUpdate()
            ->firstOrFail();
    }

    /**
     * Lock and validate an optional room.
     */
    private function lockRoom(
        int $tenantId,
        ?int $roomId
    ): void {
        if ($roomId === null) {
            return;
        }

        $room = Room::query()
            ->where('tenant_id', $tenantId)
            ->whereKey($roomId)
            ->lockForUpdate()
            ->first();

        if ($room === null || ! $room->is_active) {
            $this->validationError(
                'room_id',
                'La sala non è attiva o non appartiene allo studio.'
            );
        }
    }

    /**
     * Check whether equipment is assigned to an upcoming appointment.
     */
    private function hasUpcomingAppointments(
        Equipment $equipment
    ): bool {
        return $equipment->appointments()
            ->whereIn('status', [
                'scheduled',
                'confirmed',
                'checked_in',
                'in_progress',
            ])
            ->where('end_at', '>', now())
            ->exists();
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