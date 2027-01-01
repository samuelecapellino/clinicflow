<?php

namespace App\Services;

use App\Models\Appointment;
use App\Models\Dentist;
use App\Models\DentistAvailability;
use App\Models\DentistTimeOff;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DentistAvailabilityService
{
    public function createAvailability(
        TenantUser $membership,
        array $data
    ): array {
        $tenant = $this->resolveTenant($membership);

        $dentist = $this->resolveTargetDentist(
            $tenant,
            $membership,
            isset($data['dentist_id']) ? (int) $data['dentist_id'] : null
        );

        $values = $this->normalizeAvailabilityData($data);

        $availability = DB::transaction(function () use (
            $tenant,
            $dentist,
            $values
        ): DentistAvailability {
            $this->lockDentist($tenant->id, $dentist->id);

            $this->assertNoAvailabilityOverlap(
                $tenant->id,
                $dentist->id,
                $values
            );

            $availability = new DentistAvailability();

            $availability->fill([
                ...$values,
                'tenant_id' => $tenant->id,
                'dentist_id' => $dentist->id,
                'is_active' => true,
            ]);

            $availability->save();

            // Verifica che gli appuntamenti operativi esistenti
            // rientrino nelle fasce di disponibilità risultanti.
            // Se non sono compatibili, la transazione viene annullata.
            $this->assertAppointmentsFitAvailability(
                $tenant,
                $dentist
            );

            return $availability;
        }, 3);

        return $this->formatAvailability($availability);
    }

    public function updateAvailability(
        TenantUser $membership,
        int $availabilityId,
        array $data
    ): array {
        $tenant = $this->resolveTenant($membership);

        $availability = DentistAvailability::query()
            ->where('tenant_id', $tenant->id)
            ->whereKey($availabilityId)
            ->firstOrFail();

        $dentist = $this->resolveTargetDentist(
            $tenant,
            $membership,
            (int) $availability->dentist_id
        );

        $values = $this->normalizeAvailabilityData($data);

        $availability = DB::transaction(function () use (
            $tenant,
            $dentist,
            $availabilityId,
            $values
        ): DentistAvailability {
            $this->lockDentist($tenant->id, $dentist->id);

            $availability = DentistAvailability::query()
                ->where('tenant_id', $tenant->id)
                ->where('dentist_id', $dentist->id)
                ->whereKey($availabilityId)
                ->lockForUpdate()
                ->firstOrFail();

            $this->assertNoAvailabilityOverlap(
                $tenant->id,
                $dentist->id,
                $values,
                $availability->id
            );

            $availability->fill($values);
            $availability->save();

            // La modifica non deve rendere incompatibili
            // appuntamenti operativi già presenti.
            $this->assertAppointmentsFitAvailability(
                $tenant,
                $dentist
            );

            return $availability;
        }, 3);

        return $this->formatAvailability($availability);
    }

    public function deactivateAvailability(
        TenantUser $membership,
        int $availabilityId
    ): array {
        $tenant = $this->resolveTenant($membership);

        $availability = DentistAvailability::query()
            ->where('tenant_id', $tenant->id)
            ->whereKey($availabilityId)
            ->firstOrFail();

        $dentist = $this->resolveTargetDentist(
            $tenant,
            $membership,
            (int) $availability->dentist_id
        );

        $availability = DB::transaction(function () use (
            $tenant,
            $dentist,
            $availabilityId
        ): DentistAvailability {
            $this->lockDentist($tenant->id, $dentist->id);

            $availability = DentistAvailability::query()
                ->where('tenant_id', $tenant->id)
                ->where('dentist_id', $dentist->id)
                ->whereKey($availabilityId)
                ->lockForUpdate()
                ->firstOrFail();

            $availability->is_active = false;
            $availability->save();

            // Se la disattivazione lascia appuntamenti senza
            // una fascia disponibile, la transazione viene annullata.
            $this->assertAppointmentsFitAvailability(
                $tenant,
                $dentist
            );

            return $availability;
        }, 3);

        return $this->formatAvailability($availability);
    }

    public function requestTimeOff(
        TenantUser $membership,
        User $actor,
        array $data
    ): array {
        $tenant = $this->resolveTenant($membership);

        $dentist = $this->resolveTargetDentist(
            $tenant,
            $membership,
            isset($data['dentist_id']) ? (int) $data['dentist_id'] : null
        );

        $period = $this->resolveLocalPeriod(
            $tenant,
            (string) $data['start_at'],
            (string) $data['end_at']
        );

        $timeOff = DB::transaction(function () use (
            $tenant,
            $dentist,
            $actor,
            $data,
            $period
        ): DentistTimeOff {
            $this->lockDentist($tenant->id, $dentist->id);

            $this->assertNoTimeOffOverlap(
                $tenant->id,
                $dentist->id,
                $period['start_utc'],
                $period['end_utc']
            );

            $timeOff = new DentistTimeOff();

            $timeOff->fill([
                'tenant_id' => $tenant->id,
                'dentist_id' => $dentist->id,
                'start_at' => $period['start_utc'],
                'end_at' => $period['end_utc'],
                'type' => $data['type'],
                'reason' => $data['reason'] ?? null,
                'status' => 'pending',
                'created_by' => $actor->id,
            ]);

            $timeOff->save();

            return $timeOff;
        }, 3);

        return $this->formatTimeOff(
            $timeOff,
            $tenant->timezone ?: config('app.timezone')
        );
    }

    public function reviewTimeOff(
        TenantUser $membership,
        int $timeOffId,
        string $decision
    ): array {
        if (! in_array($decision, ['approved', 'rejected'], true)) {
            $this->validationError(
                'status',
                'La decisione deve essere approved oppure rejected.'
            );
        }

        $tenant = $this->resolveTenant($membership);

        $existing = DentistTimeOff::query()
            ->where('tenant_id', $tenant->id)
            ->whereKey($timeOffId)
            ->firstOrFail();

        $timeOff = DB::transaction(function () use (
            $tenant,
            $existing,
            $timeOffId,
            $decision
        ): DentistTimeOff {
            $this->lockDentist(
                $tenant->id,
                (int) $existing->dentist_id
            );

            $timeOff = DentistTimeOff::query()
                ->where('tenant_id', $tenant->id)
                ->whereKey($timeOffId)
                ->lockForUpdate()
                ->firstOrFail();

            if ($timeOff->status !== 'pending') {
                $this->validationError(
                    'status',
                    'È possibile esaminare soltanto richieste in attesa.'
                );
            }

            if ($decision === 'approved') {
                $startUtc = $timeOff->start_at
                    ->utc()
                    ->toDateTimeString();

                $endUtc = $timeOff->end_at
                    ->utc()
                    ->toDateTimeString();

                $this->assertNoTimeOffOverlap(
                    $tenant->id,
                    (int) $timeOff->dentist_id,
                    $startUtc,
                    $endUtc,
                    $timeOff->id
                );

                $this->assertNoAppointmentConflict(
                    $tenant->id,
                    (int) $timeOff->dentist_id,
                    $startUtc,
                    $endUtc
                );
            }

            $timeOff->status = $decision;
            $timeOff->save();

            return $timeOff;
        }, 3);

        return $this->formatTimeOff(
            $timeOff,
            $tenant->timezone ?: config('app.timezone')
        );
    }

    /**
     * Verifica che gli appuntamenti operativi del professionista
     * rientrino ancora nelle fasce settimanali attive.
     *
     * I giorni senza disponibilità configurate restano compatibili
     * con gli appuntamenti precedenti.
     */
    private function assertAppointmentsFitAvailability(
        Tenant $tenant,
        Dentist $dentist
    ): void {
        $timezone = $tenant->timezone ?: config('app.timezone');

        $availabilitySlots = DentistAvailability::query()
            ->where('tenant_id', $tenant->id)
            ->where('dentist_id', $dentist->id)
            ->where('is_active', true)
            ->get([
                'day_of_week',
                'start_time',
                'end_time',
                'effective_from',
                'effective_until',
            ]);

        $appointments = Appointment::query()
            ->where('tenant_id', $tenant->id)
            ->where('dentist_id', $dentist->id)
            ->whereIn('status', [
                'scheduled',
                'confirmed',
                'checked_in',
                'in_progress',
            ])
            ->orderBy('start_at')
            ->get([
                'id',
                'start_at',
                'end_at',
            ]);

        foreach ($appointments as $appointment) {
            $start = CarbonImmutable::parse(
                $appointment->start_at
            )->setTimezone($timezone);

            $end = CarbonImmutable::parse(
                $appointment->end_at
            )->setTimezone($timezone);

            $appointmentDate = $start->toDateString();
            $dayOfWeek = (int) $start->dayOfWeek;

            $applicableSlots = $availabilitySlots->filter(
                function (DentistAvailability $slot) use (
                    $appointmentDate,
                    $dayOfWeek
                ): bool {
                    if ((int) $slot->day_of_week !== $dayOfWeek) {
                        return false;
                    }

                    if (
                        $slot->effective_from !== null
                        && $appointmentDate < $slot->effective_from->toDateString()
                    ) {
                        return false;
                    }

                    if (
                        $slot->effective_until !== null
                        && $appointmentDate > $slot->effective_until->toDateString()
                    ) {
                        return false;
                    }

                    return true;
                }
            );

            // Nessuna fascia configurata per questo giorno:
            // non applichiamo retroattivamente nuove restrizioni.
            if ($applicableSlots->isEmpty()) {
                continue;
            }

            $fits = $applicableSlots->contains(
                function (DentistAvailability $slot) use (
                    $start,
                    $end,
                    $appointmentDate,
                    $timezone
                ): bool {
                    $slotStart = CarbonImmutable::parse(
                        $appointmentDate . ' ' . $slot->start_time,
                        $timezone
                    );

                    $slotEnd = CarbonImmutable::parse(
                        $appointmentDate . ' ' . $slot->end_time,
                        $timezone
                    );

                    return $start->greaterThanOrEqualTo($slotStart)
                        && $end->lessThanOrEqualTo($slotEnd);
                }
            );

            if (! $fits) {
                $this->validationError(
                    'availability',
                    'Non è possibile modificare o disattivare questa disponibilità: il professionista ha appuntamenti attivi fuori dalle fasce orarie risultanti.'
                );
            }
        }
    }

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

    private function resolveTargetDentist(
        Tenant $tenant,
        TenantUser $membership,
        ?int $requestedDentistId
    ): Dentist {
        $membership->loadMissing('role');

        if (in_array(
            $membership->role?->slug,
            ['dentist', 'hygienist'],
            true
        )) {
            $ownDentist = Dentist::query()
                ->where('tenant_id', $tenant->id)
                ->where('tenant_user_id', $membership->id)
                ->where('is_active', true)
                ->whereHas(
                    'tenantUser',
                    fn ($query) => $query
                        ->where('status', 'active')
                )
                ->first();

            if (
                $ownDentist === null
                || (
                    $requestedDentistId !== null
                    && $requestedDentistId !== (int) $ownDentist->id
                )
            ) {
                abort(
                    403,
                    'Puoi gestire soltanto la tua disponibilità e le tue assenze.'
                );
            }

            return $ownDentist;
        }

        if ($requestedDentistId === null) {
            $this->validationError(
                'dentist_id',
                'Seleziona un professionista.'
            );
        }

        $dentist = Dentist::query()
            ->where('tenant_id', $tenant->id)
            ->whereKey($requestedDentistId)
            ->where('is_active', true)
            ->whereHas(
                'tenantUser',
                fn ($query) => $query
                    ->where('tenant_id', $tenant->id)
                    ->where('status', 'active')
            )
            ->first();

        if ($dentist === null) {
            $this->validationError(
                'dentist_id',
                'Il professionista non è attivo o non appartiene allo studio.'
            );
        }

        return $dentist;
    }

    private function lockDentist(
        int $tenantId,
        int $dentistId
    ): Dentist {
        $dentist = Dentist::query()
            ->where('tenant_id', $tenantId)
            ->whereKey($dentistId)
            ->where('is_active', true)
            ->lockForUpdate()
            ->first();

        if ($dentist === null) {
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
                'L’associazione del professionista allo studio non è attiva.'
            );
        }

        return $dentist;
    }

    /**
     * @return array{
     *     day_of_week: int,
     *     start_time: string,
     *     end_time: string,
     *     effective_from: ?string,
     *     effective_until: ?string
     * }
     */
    private function normalizeAvailabilityData(array $data): array
    {
        $day = filter_var(
            $data['day_of_week'] ?? null,
            FILTER_VALIDATE_INT
        );

        if ($day === false || $day < 0 || $day > 6) {
            $this->validationError(
                'day_of_week',
                'Il giorno della settimana deve essere compreso tra 0 e 6.'
            );
        }

        $startTime = $this->normalizeTime(
            (string) ($data['start_time'] ?? ''),
            'start_time'
        );

        $endTime = $this->normalizeTime(
            (string) ($data['end_time'] ?? ''),
            'end_time'
        );

        if ($endTime <= $startTime) {
            $this->validationError(
                'end_time',
                'L’orario di fine deve essere successivo all’orario di inizio.'
            );
        }

        $effectiveFrom = $this->normalizeDate(
            $data['effective_from'] ?? null,
            'effective_from'
        );

        $effectiveUntil = $this->normalizeDate(
            $data['effective_until'] ?? null,
            'effective_until'
        );

        if (
            $effectiveFrom !== null
            && $effectiveUntil !== null
            && $effectiveUntil < $effectiveFrom
        ) {
            $this->validationError(
                'effective_until',
                'La data finale deve essere successiva o uguale a quella iniziale.'
            );
        }

        return [
            'day_of_week' => (int) $day,
            'start_time' => $startTime,
            'end_time' => $endTime,
            'effective_from' => $effectiveFrom,
            'effective_until' => $effectiveUntil,
        ];
    }

    private function assertNoAvailabilityOverlap(
        int $tenantId,
        int $dentistId,
        array $values,
        ?int $ignoreId = null
    ): void {
        $query = DentistAvailability::query()
            ->where('tenant_id', $tenantId)
            ->where('dentist_id', $dentistId)
            ->where('day_of_week', $values['day_of_week'])
            ->where('is_active', true)
            ->where('start_time', '<', $values['end_time'])
            ->where('end_time', '>', $values['start_time'])
            ->when(
                $ignoreId !== null,
                fn ($query) => $query->where('id', '<>', $ignoreId)
            );

        if ($values['effective_from'] !== null) {
            $query->where(function ($dateQuery) use ($values) {
                $dateQuery
                    ->whereNull('effective_until')
                    ->orWhereDate(
                        'effective_until',
                        '>=',
                        $values['effective_from']
                    );
            });
        }

        if ($values['effective_until'] !== null) {
            $query->where(function ($dateQuery) use ($values) {
                $dateQuery
                    ->whereNull('effective_from')
                    ->orWhereDate(
                        'effective_from',
                        '<=',
                        $values['effective_until']
                    );
            });
        }

        if ($query->exists()) {
            $this->validationError(
                'start_time',
                'Questa fascia si sovrappone a un’altra disponibilità attiva.'
            );
        }
    }

    private function assertNoTimeOffOverlap(
        int $tenantId,
        int $dentistId,
        string $startUtc,
        string $endUtc,
        ?int $ignoreId = null
    ): void {
        $exists = DentistTimeOff::query()
            ->where('tenant_id', $tenantId)
            ->where('dentist_id', $dentistId)
            ->whereIn('status', ['pending', 'approved'])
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
                'Esiste già una richiesta o un’assenza approvata sovrapposta.'
            );
        }
    }

    private function assertNoAppointmentConflict(
        int $tenantId,
        int $dentistId,
        string $startUtc,
        string $endUtc
    ): void {
        $exists = Appointment::query()
            ->where('tenant_id', $tenantId)
            ->where('dentist_id', $dentistId)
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
                'Non puoi approvare l’assenza: il professionista ha appuntamenti attivi in questo intervallo.'
            );
        }
    }

    /**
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

    private function parseLocalDateTime(
        string $value,
        string $timezone,
        string $field
    ): CarbonImmutable {
        $value = trim($value);

        if (preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/', $value)) {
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

    private function normalizeDate(
        mixed $value,
        string $field
    ): ?string {
        if ($value === null || $value === '') {
            return null;
        }

        if (! is_string($value)) {
            $this->validationError(
                $field,
                'La data indicata non è valida.'
            );
        }

        try {
            $date = CarbonImmutable::createFromFormat(
                '!Y-m-d',
                $value
            );
        } catch (\Throwable) {
            $date = null;
        }

        if (
            ! $date instanceof CarbonImmutable
            || $date->toDateString() !== $value
        ) {
            $this->validationError(
                $field,
                'Usa il formato data AAAA-MM-GG.'
            );
        }

        return $date->toDateString();
    }

    private function normalizeTime(
        string $value,
        string $field
    ): string {
        $value = trim($value);

        if (preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/', $value)) {
            return $value . ':00';
        }

        if (preg_match(
            '/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/',
            $value
        )) {
            return $value;
        }

        $this->validationError(
            $field,
            'Inserisci un orario valido nel formato HH:MM.'
        );
    }

    private function formatAvailability(
        DentistAvailability $availability
    ): array {
        return [
            'id' => $availability->id,
            'dentist_id' => $availability->dentist_id,
            'day_of_week' => $availability->day_of_week,
            'start_time' => $availability->start_time,
            'end_time' => $availability->end_time,
            'effective_from' => $availability->effective_from
                ?->toDateString(),
            'effective_until' => $availability->effective_until
                ?->toDateString(),
            'is_active' => $availability->is_active,
        ];
    }

    private function formatTimeOff(
        DentistTimeOff $timeOff,
        string $timezone
    ): array {
        return [
            'id' => $timeOff->id,
            'dentist_id' => $timeOff->dentist_id,
            'type' => $timeOff->type,
            'reason' => $timeOff->reason,
            'status' => $timeOff->status,
            'start_at' => $timeOff->start_at
                ?->setTimezone($timezone)
                ->toIso8601String(),
            'end_at' => $timeOff->end_at
                ?->setTimezone($timezone)
                ->toIso8601String(),
            'created_by' => $timeOff->created_by,
        ];
    }

    private function validationError(
        string $field,
        string $message
    ): never {
        throw ValidationException::withMessages([
            $field => [$message],
        ]);
    }
}
