<?php

namespace App\Services;

use App\Models\Appointment;
use App\Models\Dentist;
use App\Models\DentistAvailability;
use App\Models\DentistTimeOff;
use App\Models\Equipment;
use App\Models\EquipmentMaintenance;
use App\Models\Patient;
use App\Models\Room;
use App\Models\RoomBlock;
use App\Models\StudioBusinessHour;
use App\Models\StudioClosure;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\Treatment;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AppointmentService
{
    /**
     * Create an appointment and its treatment/equipment assignments.
     *
     * @param array<string, mixed> $data
     */
    public function create(
        TenantUser $membership,
        User $actor,
        array $data
    ): array {
        $tenant = $this->resolveActiveTenant($membership);

        $patientId = (int) $data['patient_id'];
        $dentistId = (int) $data['dentist_id'];

        $roomId = isset($data['room_id'])
            ? (int) $data['room_id']
            : null;

        $equipmentIds = array_map(
            'intval',
            $data['equipment_ids'] ?? []
        );

        $treatmentItems = $data['treatments'] ?? [];

        $this->assertProfessionalScope($membership, $dentistId);

        $appointment = DB::transaction(function () use (
            $tenant,
            $actor,
            $patientId,
            $dentistId,
            $roomId,
            $equipmentIds,
            $treatmentItems,
            $data
        ): Appointment {
            // Fixed lock order:
            // tenant -> patient -> dentist -> room -> equipment -> treatments.
            $this->lockTenant($tenant->id);

            $this->lockPatient($tenant->id, $patientId);

            $this->lockDentist($tenant->id, $dentistId);

            if ($roomId !== null) {
                $this->lockRoom($tenant->id, $roomId);
            }

            $equipmentModels = $this->lockEquipments(
                $tenant->id,
                $equipmentIds,
                $roomId
            );

            $treatments = $this->lockTreatments(
                $tenant->id,
                $treatmentItems
            );

            $period = $this->resolveAppointmentPeriod(
                $tenant,
                $data['start_at'],
                $data['end_at']
            );

            $this->assertTreatmentDuration(
                $treatments,
                $period['duration_minutes']
            );

            $this->assertDentistAvailability(
                $tenant->id,
                $dentistId,
                $period
            );

            $this->assertStudioBusinessHours(
                $tenant->id,
                $period
            );

            $this->assertNoStudioClosure(
                $tenant->id,
                $period['start_utc'],
                $period['end_utc']
            );

            $this->assertRoomNotBlocked(
                $tenant->id,
                $roomId,
                $period['start_utc'],
                $period['end_utc']
            );

            $this->assertNoConflicts(
                $tenant->id,
                $patientId,
                $dentistId,
                $roomId,
                $period['start_utc'],
                $period['end_utc']
            );

            $this->assertEquipmentAvailability(
                $tenant->id,
                $equipmentModels,
                $period['start_utc'],
                $period['end_utc']
            );

            $appointment = new Appointment();

            $appointment->fill([
                'tenant_id' => $tenant->id,
                'patient_id' => $patientId,
                'dentist_id' => $dentistId,
                'room_id' => $roomId,
                'start_at' => $period['start_utc'],
                'end_at' => $period['end_utc'],
                'status' => 'scheduled',
                'title' => $data['title'] ?? null,
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
            ]);

            $appointment->save();

            $this->saveTreatments(
                $appointment,
                $tenant->id,
                $treatments
            );

            $this->saveEquipments(
                $appointment,
                $tenant->id,
                $equipmentIds
            );

            return $appointment;
        }, 3);

        return $this->formatAppointment(
            $appointment,
            $tenant->timezone ?: config('app.timezone')
        );
    }

    /**
     * Reschedule or update the organizational details of an appointment.
     *
     * Patient, dentist and room assignments remain unchanged.
     *
     * If equipment_ids is omitted, existing equipment assignments
     * are preserved and checked against the new appointment period.
     *
     * @param array<string, mixed> $data
     */
    public function update(
        TenantUser $membership,
        int $appointmentId,
        array $data
    ): array {
        $tenant = $this->resolveActiveTenant($membership);

        $appointment = DB::transaction(function () use (
            $tenant,
            $membership,
            $appointmentId,
            $data
        ): Appointment {
            $this->lockTenant($tenant->id);

            $appointment = Appointment::query()
                ->where('tenant_id', $tenant->id)
                ->whereKey($appointmentId)
                ->lockForUpdate()
                ->firstOrFail();

            $this->assertProfessionalScope(
                $membership,
                (int) $appointment->dentist_id
            );

            if (! in_array($appointment->status, [
                'scheduled',
                'confirmed',
            ], true)) {
                $this->validationError(
                    'appointment',
                    'È possibile modificare soltanto appuntamenti programmati o confermati.'
                );
            }

            $this->lockPatient(
                $tenant->id,
                (int) $appointment->patient_id
            );

            $this->lockDentist(
                $tenant->id,
                (int) $appointment->dentist_id
            );

            if ($appointment->room_id !== null) {
                $this->lockRoom(
                    $tenant->id,
                    (int) $appointment->room_id
                );
            }

            // Preserve existing equipment unless equipment_ids is supplied.
            $equipmentIds = array_key_exists('equipment_ids', $data)
                ? array_map('intval', $data['equipment_ids'])
                : $appointment->equipments()
                    ->pluck('equipments.id')
                    ->map(fn ($id): int => (int) $id)
                    ->all();

            $equipmentModels = $this->lockEquipments(
                $tenant->id,
                $equipmentIds,
                $appointment->room_id !== null
                    ? (int) $appointment->room_id
                    : null
            );

            $period = $this->resolveAppointmentPeriod(
                $tenant,
                $data['start_at'],
                $data['end_at']
            );

            $treatments = null;

            if (array_key_exists('treatments', $data)) {
                $treatments = $this->lockTreatments(
                    $tenant->id,
                    $data['treatments']
                );

                $this->assertTreatmentDuration(
                    $treatments,
                    $period['duration_minutes']
                );
            }

            $this->assertDentistAvailability(
                $tenant->id,
                (int) $appointment->dentist_id,
                $period
            );

            $this->assertStudioBusinessHours(
                $tenant->id,
                $period
            );

            $this->assertNoStudioClosure(
                $tenant->id,
                $period['start_utc'],
                $period['end_utc']
            );

            $this->assertRoomNotBlocked(
                $tenant->id,
                $appointment->room_id !== null
                    ? (int) $appointment->room_id
                    : null,
                $period['start_utc'],
                $period['end_utc']
            );

            $this->assertNoConflicts(
                $tenant->id,
                (int) $appointment->patient_id,
                (int) $appointment->dentist_id,
                $appointment->room_id !== null
                    ? (int) $appointment->room_id
                    : null,
                $period['start_utc'],
                $period['end_utc'],
                $appointment->id
            );

            $this->assertEquipmentAvailability(
                $tenant->id,
                $equipmentModels,
                $period['start_utc'],
                $period['end_utc'],
                $appointment->id
            );

            $appointment->start_at = $period['start_utc'];
            $appointment->end_at = $period['end_utc'];

            if (array_key_exists('title', $data)) {
                $appointment->title = $data['title'];
            }

            if (array_key_exists('notes', $data)) {
                $appointment->notes = $data['notes'];
            }

            $appointment->save();

            if ($treatments !== null) {
                $this->saveTreatments(
                    $appointment,
                    $tenant->id,
                    $treatments
                );
            }

            if (array_key_exists('equipment_ids', $data)) {
                $this->saveEquipments(
                    $appointment,
                    $tenant->id,
                    $equipmentIds
                );
            }

            return $appointment;
        }, 3);

        return $this->formatAppointment(
            $appointment,
            $tenant->timezone ?: config('app.timezone')
        );
    }

    /**
     * Move an appointment through its allowed operational states.
     */
    public function updateStatus(
        TenantUser $membership,
        int $appointmentId,
        string $newStatus
    ): array {
        $tenant = $this->resolveActiveTenant($membership);

        $appointment = DB::transaction(function () use (
            $tenant,
            $membership,
            $appointmentId,
            $newStatus
        ): Appointment {
            $appointment = Appointment::query()
                ->where('tenant_id', $tenant->id)
                ->whereKey($appointmentId)
                ->lockForUpdate()
                ->firstOrFail();

            $this->assertProfessionalScope(
                $membership,
                (int) $appointment->dentist_id
            );

            $transitions = [
                'scheduled' => [
                    'confirmed',
                    'no_show',
                ],
                'confirmed' => [
                    'checked_in',
                    'no_show',
                ],
                'checked_in' => [
                    'in_progress',
                    'no_show',
                ],
                'in_progress' => [
                    'completed',
                ],
                'completed' => [],
                'cancelled' => [],
                'no_show' => [],
            ];

            $allowed = $transitions[$appointment->status] ?? [];

            if (! in_array($newStatus, $allowed, true)) {
                $this->validationError(
                    'status',
                    'Il passaggio di stato richiesto non è consentito.'
                );
            }

            $appointment->status = $newStatus;
            $appointment->save();

            return $appointment;
        }, 3);

        return $this->formatAppointment(
            $appointment,
            $tenant->timezone ?: config('app.timezone')
        );
    }

    /**
     * Cancel an appointment without deleting its historical record.
     */
    public function cancel(
        TenantUser $membership,
        int $appointmentId,
        ?string $reason = null
    ): array {
        $tenant = $this->resolveActiveTenant($membership);

        $appointment = DB::transaction(function () use (
            $tenant,
            $membership,
            $appointmentId,
            $reason
        ): Appointment {
            $appointment = Appointment::query()
                ->where('tenant_id', $tenant->id)
                ->whereKey($appointmentId)
                ->lockForUpdate()
                ->firstOrFail();

            $this->assertProfessionalScope(
                $membership,
                (int) $appointment->dentist_id
            );

            if ($appointment->status === 'cancelled') {
                return $appointment;
            }

            if (! in_array($appointment->status, [
                'scheduled',
                'confirmed',
                'checked_in',
            ], true)) {
                $this->validationError(
                    'appointment',
                    'Questo appuntamento non può più essere cancellato.'
                );
            }

            $appointment->status = 'cancelled';
            $appointment->cancellation_reason = $reason;
            $appointment->save();

            return $appointment;
        }, 3);

        return $this->formatAppointment(
            $appointment,
            $tenant->timezone ?: config('app.timezone')
        );
    }

    /**
     * Resolve and validate the active tenant context.
     */
    private function resolveActiveTenant(TenantUser $membership): Tenant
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
            abort(403, "Lo studio o l'associazione utente non sono attivi.");
        }

        return $membership->tenant;
    }

    /**
     * Dentists and hygienists may operate only on their own calendar.
     */
    private function assertProfessionalScope(
        TenantUser $membership,
        int $requestedDentistId
    ): void {
        $membership->loadMissing('role');

        if (! in_array(
            $membership->role?->slug,
            ['dentist', 'hygienist'],
            true
        )) {
            return;
        }

        $ownDentistId = Dentist::query()
            ->where('tenant_id', $membership->tenant_id)
            ->where('tenant_user_id', $membership->id)
            ->where('is_active', true)
            ->value('id');

        if (
            $ownDentistId === null
            || (int) $ownDentistId !== $requestedDentistId
        ) {
            abort(
                403,
                'Puoi gestire soltanto gli appuntamenti del tuo calendario.'
            );
        }
    }

    /**
     * Lock the tenant before checking or changing its schedule.
     */
    private function lockTenant(int $tenantId): void
    {
        Tenant::query()
            ->whereKey($tenantId)
            ->lockForUpdate()
            ->firstOrFail();
    }

    /**
     * Lock and validate a patient belonging to this tenant.
     */
    private function lockPatient(int $tenantId, int $patientId): Patient
    {
        $patient = Patient::query()
            ->where('tenant_id', $tenantId)
            ->whereKey($patientId)
            ->lockForUpdate()
            ->first();

        if ($patient === null || ! $patient->is_active) {
            $this->validationError(
                'patient_id',
                'Il paziente non è attivo o non appartiene allo studio.'
            );
        }

        return $patient;
    }

    /**
     * Lock and validate a dentist belonging to this tenant.
     */
    private function lockDentist(int $tenantId, int $dentistId): Dentist
    {
        $dentist = Dentist::query()
            ->where('tenant_id', $tenantId)
            ->whereKey($dentistId)
            ->lockForUpdate()
            ->first();

        if ($dentist === null || ! $dentist->is_active) {
            $this->validationError(
                'dentist_id',
                'Il professionista non è attivo o non appartiene allo studio.'
            );
        }

        $activeMembership = TenantUser::query()
            ->whereKey($dentist->tenant_user_id)
            ->where('tenant_id', $tenantId)
            ->where('status', 'active')
            ->exists();

        if (! $activeMembership) {
            $this->validationError(
                'dentist_id',
                "L'associazione del professionista allo studio non è attiva."
            );
        }

        return $dentist;
    }

    /**
     * Lock and validate a room belonging to this tenant.
     */
    private function lockRoom(int $tenantId, int $roomId): Room
    {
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

        return $room;
    }

    /**
     * Lock and validate equipment belonging to this tenant.
     *
     * Equipment is locked in ascending ID order.
     *
     * @param array<int, int> $equipmentIds
     * @return array<int, Equipment>
     */
    private function lockEquipments(
        int $tenantId,
        array $equipmentIds,
        ?int $roomId
    ): array {
        $ids = collect($equipmentIds)
            ->map(fn ($id): int => (int) $id)
            ->unique()
            ->sort()
            ->values();

        if ($ids->isEmpty()) {
            return [];
        }

        $equipments = Equipment::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('id', $ids)
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        if ($equipments->count() !== $ids->count()) {
            $this->validationError(
                'equipment_ids',
                'Una o più attrezzature non appartengono allo studio.'
            );
        }

        foreach ($equipments as $equipment) {
            if ($equipment->status !== 'operational') {
                $this->validationError(
                    'equipment_ids',
                    "L'attrezzatura {$equipment->name} non è operativa."
                );
            }

            if (
                $equipment->room_id !== null
                && (
                    $roomId === null
                    || (int) $equipment->room_id !== $roomId
                )
            ) {
                $this->validationError(
                    'equipment_ids',
                    "L'attrezzatura {$equipment->name} è assegnata a una sala diversa da quella dell'appuntamento."
                );
            }
        }

        return $equipments->all();
    }

    /**
     * Lock and load active treatments belonging to this tenant.
     *
     * @param array<int, array<string, mixed>> $items
     * @return array<int, array{treatment: Treatment, quantity: int, notes: ?string}>
     */
    private function lockTreatments(
        int $tenantId,
        array $items
    ): array {
        if ($items === []) {
            return [];
        }

        $ids = collect($items)
            ->pluck('treatment_id')
            ->map(fn ($id): int => (int) $id)
            ->unique()
            ->sort()
            ->values();

        $treatments = Treatment::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('id', $ids)
            ->where('is_active', true)
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        if ($treatments->count() !== $ids->count()) {
            $this->validationError(
                'treatments',
                'Uno o più trattamenti non sono attivi o non appartengono allo studio.'
            );
        }

        $result = [];

        foreach ($items as $item) {
            $treatmentId = (int) $item['treatment_id'];
            $treatment = $treatments->get($treatmentId);

            $result[] = [
                'treatment' => $treatment,
                'quantity' => (int) ($item['quantity'] ?? 1),
                'notes' => $item['notes'] ?? null,
            ];
        }

        return $result;
    }

    /**
     * Parse local studio times and convert them to UTC for storage.
     *
     * @return array{
     *     start: CarbonImmutable,
     *     end: CarbonImmutable,
     *     start_utc: string,
     *     end_utc: string,
     *     duration_minutes: int
     * }
     */
    private function resolveAppointmentPeriod(
        Tenant $tenant,
        string $startValue,
        string $endValue
    ): array {
        $timezone = $tenant->timezone ?: config('app.timezone');

        $start = CarbonImmutable::createFromFormat(
            '!Y-m-d H:i:s',
            $startValue,
            $timezone
        );

        $end = CarbonImmutable::createFromFormat(
            '!Y-m-d H:i:s',
            $endValue,
            $timezone
        );

        if (
            ! $start instanceof CarbonImmutable
            || ! $end instanceof CarbonImmutable
        ) {
            $this->validationError(
                'start_at',
                'La data o l’orario dell’appuntamento non sono validi.'
            );
        }

        if (! $end->greaterThan($start)) {
            $this->validationError(
                'end_at',
                'L’orario di fine deve essere successivo all’orario di inizio.'
            );
        }

        if ($start->toDateString() !== $end->toDateString()) {
            $this->validationError(
                'end_at',
                'Un appuntamento non può attraversare due giorni differenti.'
            );
        }

        $durationMinutes = (int) $start->diffInMinutes($end);

        if ($durationMinutes > 720) {
            $this->validationError(
                'end_at',
                'La durata massima di un appuntamento è di 12 ore.'
            );
        }

        return [
            'start' => $start,
            'end' => $end,
            'start_utc' => $start->utc()->toDateTimeString(),
            'end_utc' => $end->utc()->toDateTimeString(),
            'duration_minutes' => $durationMinutes,
        ];
    }

    /**
     * Ensure selected treatment durations match the appointment slot.
     *
     * @param array<int, array{treatment: Treatment, quantity: int, notes: ?string}> $treatments
     */
    private function assertTreatmentDuration(
        array $treatments,
        int $appointmentDuration
    ): void {
        if ($treatments === []) {
            return;
        }

        $totalDuration = array_sum(
            array_map(
                fn (array $item): int =>
                    (int) $item['treatment']->duration_minutes
                    * $item['quantity'],
                $treatments
            )
        );

        if ($totalDuration !== $appointmentDuration) {
            $this->validationError(
                'treatments',
                'La durata dei trattamenti selezionati deve corrispondere alla durata dell’appuntamento.'
            );
        }
    }

    /**
     * Enforce configured studio opening hours.
     *
     * If no active business hours apply to the requested date,
     * the restriction is skipped for backward compatibility.
     *
     * @param array{
     *     start: CarbonImmutable,
     *     end: CarbonImmutable,
     *     start_utc: string,
     *     end_utc: string,
     *     duration_minutes: int
     * } $period
     */
    private function assertStudioBusinessHours(
        int $tenantId,
        array $period
    ): void {
        $date = $period['start']->toDateString();

        $baseQuery = StudioBusinessHour::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->where(function ($query) use ($date) {
                $query->whereNull('effective_from')
                    ->orWhereDate('effective_from', '<=', $date);
            })
            ->where(function ($query) use ($date) {
                $query->whereNull('effective_until')
                    ->orWhereDate('effective_until', '>=', $date);
            });

        // Do not impose restrictions if the studio has not configured
        // any opening hours applicable to this date.
        if (! (clone $baseQuery)->exists()) {
            return;
        }

        $slots = (clone $baseQuery)
            ->where('day_of_week', $period['start']->dayOfWeek)
            ->get([
                'start_time',
                'end_time',
            ]);

        $startTime = $period['start']->format('H:i:s');
        $endTime = $period['end']->format('H:i:s');

        $insideBusinessHours = $slots->contains(
            fn (StudioBusinessHour $slot): bool =>
                $startTime >= $slot->start_time
                && $endTime <= $slot->end_time
        );

        if (! $insideBusinessHours) {
            $this->validationError(
                'start_at',
                'Lo studio è chiuso o non è disponibile nell’orario selezionato.'
            );
        }
    }

    /**
     * Prevent appointments during an active studio closure.
     */
    private function assertNoStudioClosure(
        int $tenantId,
        string $startUtc,
        string $endUtc
    ): void {
        $hasClosure = StudioClosure::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->where('start_at', '<', $endUtc)
            ->where('end_at', '>', $startUtc)
            ->exists();

        if ($hasClosure) {
            $this->validationError(
                'start_at',
                'Lo studio è chiuso nell’intervallo selezionato.'
            );
        }
    }

    /**
     * Prevent appointments in a room with an active temporary block.
     */
    private function assertRoomNotBlocked(
        int $tenantId,
        ?int $roomId,
        string $startUtc,
        string $endUtc
    ): void {
        if ($roomId === null) {
            return;
        }

        $hasBlock = RoomBlock::query()
            ->where('tenant_id', $tenantId)
            ->where('room_id', $roomId)
            ->where('status', 'active')
            ->where('start_at', '<', $endUtc)
            ->where('end_at', '>', $startUtc)
            ->exists();

        if ($hasBlock) {
            $this->validationError(
                'room_id',
                'La sala è temporaneamente bloccata nell’intervallo selezionato.'
            );
        }
    }

    /**
     * Ensure the dentist has a working slot covering the entire period.
     *
     * @param array{
     *     start: CarbonImmutable,
     *     end: CarbonImmutable,
     *     start_utc: string,
     *     end_utc: string,
     *     duration_minutes: int
     * } $period
     */
    private function assertDentistAvailability(
        int $tenantId,
        int $dentistId,
        array $period
    ): void {
        $date = $period['start']->toDateString();

        $slots = DentistAvailability::query()
            ->where('tenant_id', $tenantId)
            ->where('dentist_id', $dentistId)
            ->where('day_of_week', $period['start']->dayOfWeek)
            ->where('is_active', true)
            ->where(function ($query) use ($date) {
                $query->whereNull('effective_from')
                    ->orWhereDate('effective_from', '<=', $date);
            })
            ->where(function ($query) use ($date) {
                $query->whereNull('effective_until')
                    ->orWhereDate('effective_until', '>=', $date);
            })
            ->get([
                'start_time',
                'end_time',
            ]);

        $startTime = $period['start']->format('H:i:s');
        $endTime = $period['end']->format('H:i:s');

        $insideWorkingSlot = $slots->contains(
            fn (DentistAvailability $slot): bool =>
                $startTime >= $slot->start_time
                && $endTime <= $slot->end_time
        );

        if (! $insideWorkingSlot) {
            $this->validationError(
                'start_at',
                'Il professionista non è disponibile nell’orario selezionato.'
            );
        }

        $hasApprovedTimeOff = DentistTimeOff::query()
            ->where('tenant_id', $tenantId)
            ->where('dentist_id', $dentistId)
            ->where('status', 'approved')
            ->where('start_at', '<', $period['end_utc'])
            ->where('end_at', '>', $period['start_utc'])
            ->exists();

        if ($hasApprovedTimeOff) {
            $this->validationError(
                'start_at',
                'Il professionista risulta assente nell’intervallo selezionato.'
            );
        }
    }

    /**
     * Prevent overlapping reservations for patient, dentist and room.
     */
    private function assertNoConflicts(
        int $tenantId,
        int $patientId,
        int $dentistId,
        ?int $roomId,
        string $startUtc,
        string $endUtc,
        ?int $ignoreAppointmentId = null
    ): void {
        $baseQuery = Appointment::query()
            ->where('tenant_id', $tenantId)
            ->whereNotIn('status', ['cancelled', 'no_show'])
            ->where('start_at', '<', $endUtc)
            ->where('end_at', '>', $startUtc)
            ->when(
                $ignoreAppointmentId !== null,
                fn ($query) => $query->where(
                    'id',
                    '<>',
                    $ignoreAppointmentId
                )
            );

        $patientConflict = (clone $baseQuery)
            ->where('patient_id', $patientId)
            ->exists();

        if ($patientConflict) {
            $this->validationError(
                'patient_id',
                'Il paziente ha già un appuntamento in questo intervallo.'
            );
        }

        $dentistConflict = (clone $baseQuery)
            ->where('dentist_id', $dentistId)
            ->exists();

        if ($dentistConflict) {
            $this->validationError(
                'dentist_id',
                'Il professionista ha già un appuntamento in questo intervallo.'
            );
        }

        if ($roomId !== null) {
            $roomConflict = (clone $baseQuery)
                ->where('room_id', $roomId)
                ->exists();

            if ($roomConflict) {
                $this->validationError(
                    'room_id',
                    'La sala è già occupata nell’intervallo selezionato.'
                );
            }
        }
    }

    /**
     * Check appointment and maintenance conflicts for each equipment.
     *
     * Reported and in-progress maintenance records are treated as
     * open-ended from their start date.
     *
     * @param array<int, Equipment> $equipments
     */
    private function assertEquipmentAvailability(
        int $tenantId,
        array $equipments,
        string $startUtc,
        string $endUtc,
        ?int $ignoreAppointmentId = null
    ): void {
        foreach ($equipments as $equipment) {
            $appointmentConflict = DB::table('appointment_equipment as ae')
                ->join('appointments as a', function ($join) {
                    $join->on('a.id', '=', 'ae.appointment_id')
                        ->on('a.tenant_id', '=', 'ae.tenant_id');
                })
                ->where('ae.tenant_id', $tenantId)
                ->where('ae.equipment_id', $equipment->id)
                ->whereNotIn('a.status', [
                    'cancelled',
                    'no_show',
                ])
                ->where('a.start_at', '<', $endUtc)
                ->where('a.end_at', '>', $startUtc)
                ->when(
                    $ignoreAppointmentId !== null,
                    fn ($query) => $query->where(
                        'a.id',
                        '<>',
                        $ignoreAppointmentId
                    )
                )
                ->exists();

            if ($appointmentConflict) {
                $this->validationError(
                    'equipment_ids',
                    "L'attrezzatura {$equipment->name} è già assegnata a un altro appuntamento nell'intervallo selezionato."
                );
            }

            $maintenanceConflict = EquipmentMaintenance::query()
                ->where('tenant_id', $tenantId)
                ->where('equipment_id', $equipment->id)
                ->whereIn('status', [
                    'reported',
                    'scheduled',
                    'in_progress',
                ])
                ->where(function ($query) use (
                    $startUtc,
                    $endUtc
                ) {
                    $query->where(function ($openEnded) use ($endUtc) {
                        $openEnded
                            ->whereIn('status', [
                                'reported',
                                'in_progress',
                            ])
                            ->where('start_at', '<', $endUtc);
                    })
                    ->orWhere(function ($scheduled) use (
                        $startUtc,
                        $endUtc
                    ) {
                        $scheduled
                            ->where('status', 'scheduled')
                            ->where('start_at', '<', $endUtc)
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
                    'equipment_ids',
                    "L'attrezzatura {$equipment->name} è coinvolta in una manutenzione incompatibile con l'orario selezionato."
                );
            }
        }
    }

    /**
     * Store treatment price and duration snapshots.
     *
     * @param array<int, array{treatment: Treatment, quantity: int, notes: ?string}> $treatments
     */
    private function saveTreatments(
        Appointment $appointment,
        int $tenantId,
        array $treatments
    ): void {
        DB::table('appointment_treatments')
            ->where('tenant_id', $tenantId)
            ->where('appointment_id', $appointment->id)
            ->delete();

        if ($treatments === []) {
            return;
        }

        $now = now();

        $rows = array_map(
            fn (array $item): array => [
                'tenant_id' => $tenantId,
                'appointment_id' => $appointment->id,
                'treatment_id' => $item['treatment']->id,
                'price' => $item['treatment']->price,
                'duration_minutes' => $item['treatment']->duration_minutes,
                'quantity' => $item['quantity'],
                'notes' => $item['notes'],
                'created_at' => $now,
            ],
            $treatments
        );

        DB::table('appointment_treatments')->insert($rows);
    }

    /**
     * Persist appointment-equipment assignments.
     *
     * @param array<int, int> $equipmentIds
     */
    private function saveEquipments(
        Appointment $appointment,
        int $tenantId,
        array $equipmentIds
    ): void {
        DB::table('appointment_equipment')
            ->where('tenant_id', $tenantId)
            ->where('appointment_id', $appointment->id)
            ->delete();

        if ($equipmentIds === []) {
            return;
        }

        $now = now();

        $rows = [];

        foreach ($equipmentIds as $equipmentId) {
            $rows[] = [
                'tenant_id' => $tenantId,
                'appointment_id' => $appointment->id,
                'equipment_id' => (int) $equipmentId,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        DB::table('appointment_equipment')->insert($rows);
    }

    /**
     * Format the appointment response in the studio timezone.
     */
    private function formatAppointment(
        Appointment $appointment,
        string $timezone
    ): array {
        $appointment->load([
            'patient:id,first_name,last_name',
            'dentist:id,tenant_user_id,specialization,calendar_color',
            'dentist.tenantUser:id,user_id,status',
            'dentist.tenantUser.user:id,name',
            'room:id,name',
            'appointmentTreatments.treatment:id,name',
            'equipments:id,tenant_id,room_id,code,name,status',
        ]);

        return [
            'id' => $appointment->id,
            'title' => $appointment->title,
            'notes' => $appointment->notes,
            'status' => $appointment->status,

            'start_at' => $appointment->start_at
                ?->setTimezone($timezone)
                ->toIso8601String(),

            'end_at' => $appointment->end_at
                ?->setTimezone($timezone)
                ->toIso8601String(),

            'patient' => [
                'id' => $appointment->patient?->id,
                'name' => trim(
                    ($appointment->patient?->first_name ?? '')
                    . ' '
                    . ($appointment->patient?->last_name ?? '')
                ),
            ],

            'dentist' => [
                'id' => $appointment->dentist?->id,
                'name' => $appointment->dentist
                    ?->tenantUser
                    ?->user
                    ?->name,
                'specialization' => $appointment->dentist
                    ?->specialization,
                'calendar_color' => $appointment->dentist
                    ?->calendar_color,
            ],

            'room' => $appointment->room
                ? [
                    'id' => $appointment->room->id,
                    'name' => $appointment->room->name,
                ]
                : null,

            'equipments' => $appointment->equipments
                ->map(fn ($equipment): array => [
                    'id' => $equipment->id,
                    'code' => $equipment->code,
                    'name' => $equipment->name,
                    'status' => $equipment->status,
                ])
                ->values()
                ->all(),

            'treatments' => $appointment->appointmentTreatments
                ->map(fn ($item): array => [
                    'id' => $item->treatment_id,
                    'name' => $item->treatment?->name,
                    'price' => (float) $item->price,
                    'duration_minutes' => (int) $item->duration_minutes,
                    'quantity' => (int) $item->quantity,
                    'notes' => $item->notes,
                ])
                ->values()
                ->all(),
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