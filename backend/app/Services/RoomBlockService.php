<?php

namespace App\Services;

use App\Models\Appointment;
use App\Models\Room;
use App\Models\RoomBlock;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RoomBlockService
{
    /**
     * Create a temporary block for a room.
     *
     * @param array<string, mixed> $data
     */
    public function create(
        TenantUser $membership,
        User $actor,
        array $data
    ): array {
        $tenant = $this->resolveTenant($membership);

        $roomId = (int) $data['room_id'];

        $period = $this->resolveLocalPeriod(
            $tenant,
            (string) $data['start_at'],
            (string) $data['end_at']
        );

        $block = DB::transaction(function () use (
            $tenant,
            $actor,
            $roomId,
            $data,
            $period
        ): RoomBlock {
            $this->lockRoom($tenant->id, $roomId);

            $this->assertNoBlockOverlap(
                $tenant->id,
                $roomId,
                $period['start_utc'],
                $period['end_utc']
            );

            $this->assertNoAppointmentConflict(
                $tenant->id,
                $roomId,
                $period['start_utc'],
                $period['end_utc']
            );

            $block = new RoomBlock();

            $block->fill([
                'tenant_id' => $tenant->id,
                'room_id' => $roomId,
                'start_at' => $period['start_utc'],
                'end_at' => $period['end_utc'],
                'type' => $data['type'],
                'reason' => $data['reason'] ?? null,
                'status' => 'active',
                'created_by' => $actor->id,
            ]);

            $block->save();

            return $block;
        }, 3);

        return $this->formatBlock(
            $block,
            $tenant->timezone ?: config('app.timezone')
        );
    }

    /**
     * Update an existing room block.
     *
     * The room assignment cannot be changed through this operation.
     *
     * @param array<string, mixed> $data
     */
    public function update(
        TenantUser $membership,
        int $blockId,
        array $data
    ): array {
        $tenant = $this->resolveTenant($membership);

        $existing = RoomBlock::query()
            ->where('tenant_id', $tenant->id)
            ->whereKey($blockId)
            ->firstOrFail();

        $roomId = (int) $existing->room_id;

        $period = $this->resolveLocalPeriod(
            $tenant,
            (string) $data['start_at'],
            (string) $data['end_at']
        );

        $block = DB::transaction(function () use (
            $tenant,
            $blockId,
            $roomId,
            $data,
            $period
        ): RoomBlock {
            $this->lockRoom($tenant->id, $roomId);

            $block = RoomBlock::query()
                ->where('tenant_id', $tenant->id)
                ->where('room_id', $roomId)
                ->whereKey($blockId)
                ->lockForUpdate()
                ->firstOrFail();

            if ($block->status !== 'active') {
                $this->validationError(
                    'block',
                    'Non è possibile modificare un blocco già annullato.'
                );
            }

            $this->assertNoBlockOverlap(
                $tenant->id,
                $roomId,
                $period['start_utc'],
                $period['end_utc'],
                $block->id
            );

            $this->assertNoAppointmentConflict(
                $tenant->id,
                $roomId,
                $period['start_utc'],
                $period['end_utc']
            );

            $block->fill([
                'start_at' => $period['start_utc'],
                'end_at' => $period['end_utc'],
                'type' => $data['type'],
                'reason' => $data['reason'] ?? null,
            ]);

            $block->save();

            return $block;
        }, 3);

        return $this->formatBlock(
            $block,
            $tenant->timezone ?: config('app.timezone')
        );
    }

    /**
     * Cancel a room block without deleting its history.
     */
    public function cancel(
        TenantUser $membership,
        int $blockId
    ): array {
        $tenant = $this->resolveTenant($membership);

        $block = DB::transaction(function () use (
            $tenant,
            $blockId
        ): RoomBlock {
            $block = RoomBlock::query()
                ->where('tenant_id', $tenant->id)
                ->whereKey($blockId)
                ->lockForUpdate()
                ->firstOrFail();

            if ($block->status === 'cancelled') {
                return $block;
            }

            $block->status = 'cancelled';
            $block->save();

            return $block;
        }, 3);

        return $this->formatBlock(
            $block,
            $tenant->timezone ?: config('app.timezone')
        );
    }

    /**
     * Resolve the active tenant.
     */
    private function resolveTenant(TenantUser $membership): Tenant
    {
        $membership->loadMissing([
            'tenant',
            'role',
        ]);

        if (
            $membership->status !== 'active'
            || $membership->role?->scope !== 'tenant'
            || $membership->tenant?->status !== 'active'
        ) {
            abort(
                403,
                'Lo studio o l’associazione utente non sono attivi.'
            );
        }

        return $membership->tenant;
    }

    /**
     * Lock and validate an active room belonging to the tenant.
     */
    private function lockRoom(
        int $tenantId,
        int $roomId
    ): Room {
        $room = Room::query()
            ->where('tenant_id', $tenantId)
            ->whereKey($roomId)
            ->where('is_active', true)
            ->lockForUpdate()
            ->first();

        if ($room === null) {
            $this->validationError(
                'room_id',
                'La sala non è attiva o non appartiene allo studio.'
            );
        }

        return $room;
    }

    /**
     * Prevent overlapping active blocks for the same room.
     */
    private function assertNoBlockOverlap(
        int $tenantId,
        int $roomId,
        string $startUtc,
        string $endUtc,
        ?int $ignoreId = null
    ): void {
        $exists = RoomBlock::query()
            ->where('tenant_id', $tenantId)
            ->where('room_id', $roomId)
            ->where('status', 'active')
            ->where('start_at', '<', $endUtc)
            ->where('end_at', '>', $startUtc)
            ->when(
                $ignoreId !== null,
                fn ($query) => $query->where('id', '<>', $ignoreId)
            )
            ->exists();

        if ($exists) {
            $this->validationError(
                'start_at',
                'La sala ha già un blocco attivo in questo intervallo.'
            );
        }
    }

    /**
     * Do not block a room when active appointments already use it.
     */
    private function assertNoAppointmentConflict(
        int $tenantId,
        int $roomId,
        string $startUtc,
        string $endUtc
    ): void {
        $exists = Appointment::query()
            ->where('tenant_id', $tenantId)
            ->where('room_id', $roomId)
            ->whereIn('status', [
                'scheduled',
                'confirmed',
                'checked_in',
                'in_progress',
            ])
            ->where('start_at', '<', $endUtc)
            ->where('end_at', '>', $startUtc)
            ->exists();

        if ($exists) {
            $this->validationError(
                'start_at',
                'Non puoi bloccare questa sala: esistono appuntamenti attivi nell’intervallo selezionato.'
            );
        }
    }

    /**
     * Parse local studio date-times and convert them to UTC.
     *
     * @return array{
     *     start_utc: string,
     *     end_utc: string
     * }
     */
    private function resolveLocalPeriod(
        Tenant $tenant,
        string $startValue,
        string $endValue
    ): array {
        $timezone = $tenant->timezone ?: config('app.timezone');

        $start = $this->parseLocalDateTime(
            $startValue,
            $timezone,
            'start_at'
        );

        $end = $this->parseLocalDateTime(
            $endValue,
            $timezone,
            'end_at'
        );

        if (! $end->greaterThan($start)) {
            $this->validationError(
                'end_at',
                'La data e l’orario di fine devono essere successivi all’inizio.'
            );
        }

        return [
            'start_utc' => $start->utc()->toDateTimeString(),
            'end_utc' => $end->utc()->toDateTimeString(),
        ];
    }

    /**
     * Strictly parse a local date-time.
     */
    private function parseLocalDateTime(
        string $value,
        string $timezone,
        string $field
    ): CarbonImmutable {
        $value = trim($value);

        if (preg_match(
            '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/',
            $value
        )) {
            $value .= ':00';
        }

        if (! preg_match(
            '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/',
            $value
        )) {
            $this->validationError(
                $field,
                'Usa il formato data AAAA-MM-GG HH:MM.'
            );
        }

        try {
            $date = CarbonImmutable::createFromFormat(
                '!Y-m-d H:i:s',
                $value,
                $timezone
            );
        } catch (\Throwable) {
            $date = null;
        }

        if (
            ! $date instanceof CarbonImmutable
            || $date->format('Y-m-d H:i:s') !== $value
        ) {
            $this->validationError(
                $field,
                'La data o l’orario indicati non sono validi.'
            );
        }

        return $date;
    }

    /**
     * Format a room block in the tenant timezone.
     */
    private function formatBlock(
        RoomBlock $block,
        string $timezone
    ): array {
        return [
            'id' => $block->id,
            'room_id' => $block->room_id,
            'type' => $block->type,
            'reason' => $block->reason,
            'status' => $block->status,
            'start_at' => $block->start_at
                ?->setTimezone($timezone)
                ->toIso8601String(),
            'end_at' => $block->end_at
                ?->setTimezone($timezone)
                ->toIso8601String(),
            'created_by' => $block->created_by,
        ];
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