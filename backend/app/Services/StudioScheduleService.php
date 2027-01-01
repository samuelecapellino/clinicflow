<?php

namespace App\Services;

use App\Models\Appointment;
use App\Models\StudioBusinessHour;
use App\Models\StudioClosure;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StudioScheduleService
{
    public function createBusinessHour(
        TenantUser $membership,
        array $data
    ): array {
        $tenant = $this->resolveTenant($membership);
        $values = $this->normalizeBusinessHourData($data);

        $businessHour = DB::transaction(function () use (
            $tenant,
            $values
        ): StudioBusinessHour {
            $this->lockTenant($tenant->id);

            $this->assertNoBusinessHourOverlap(
                $tenant->id,
                $values
            );

            $businessHour = new StudioBusinessHour();
            $businessHour->fill([
                ...$values,
                'tenant_id' => $tenant->id,
                'is_active' => true,
            ]);
            $businessHour->save();

            $this->assertAppointmentsFitBusinessHours($tenant);

            return $businessHour;
        }, 3);

        return $this->formatBusinessHour($businessHour);
    }

    public function updateBusinessHour(
        TenantUser $membership,
        int $businessHourId,
        array $data
    ): array {
        $tenant = $this->resolveTenant($membership);
        $values = $this->normalizeBusinessHourData($data);

        $businessHour = DB::transaction(function () use (
            $tenant,
            $businessHourId,
            $values
        ): StudioBusinessHour {
            $this->lockTenant($tenant->id);

            $businessHour = StudioBusinessHour::query()
                ->where('tenant_id', $tenant->id)
                ->whereKey($businessHourId)
                ->lockForUpdate()
                ->firstOrFail();

            $this->assertNoBusinessHourOverlap(
                $tenant->id,
                $values,
                $businessHour->id
            );

            $businessHour->fill($values);
            $businessHour->save();

            $this->assertAppointmentsFitBusinessHours($tenant);

            return $businessHour;
        }, 3);

        return $this->formatBusinessHour($businessHour);
    }

    public function deactivateBusinessHour(
        TenantUser $membership,
        int $businessHourId
    ): array {
        $tenant = $this->resolveTenant($membership);

        $businessHour = DB::transaction(function () use (
            $tenant,
            $businessHourId
        ): StudioBusinessHour {
            $this->lockTenant($tenant->id);

            $businessHour = StudioBusinessHour::query()
                ->where('tenant_id', $tenant->id)
                ->whereKey($businessHourId)
                ->lockForUpdate()
                ->firstOrFail();

            $businessHour->is_active = false;
            $businessHour->save();

            $this->assertAppointmentsFitBusinessHours($tenant);

            return $businessHour;
        }, 3);

        return $this->formatBusinessHour($businessHour);
    }

    public function createClosure(
        TenantUser $membership,
        User $actor,
        array $data
    ): array {
        $tenant = $this->resolveTenant($membership);
        $period = $this->resolveLocalPeriod(
            $tenant,
            (string) $data['start_at'],
            (string) $data['end_at']
        );

        $closure = DB::transaction(function () use (
            $tenant,
            $actor,
            $data,
            $period
        ): StudioClosure {
            $this->lockTenant($tenant->id);

            $this->assertNoClosureOverlap(
                $tenant->id,
                $period['start_utc'],
                $period['end_utc']
            );

            $this->assertNoAppointmentConflict(
                $tenant->id,
                $period['start_utc'],
                $period['end_utc']
            );

            $closure = new StudioClosure();
            $closure->fill([
                'tenant_id' => $tenant->id,
                'title' => trim((string) $data['title']),
                'type' => $data['type'],
                'start_at' => $period['start_utc'],
                'end_at' => $period['end_utc'],
                'reason' => $data['reason'] ?? null,
                'is_active' => true,
                'created_by' => $actor->id,
            ]);
            $closure->save();

            return $closure;
        }, 3);

        return $this->formatClosure(
            $closure,
            $tenant->timezone ?: config('app.timezone')
        );
    }

    public function updateClosure(
        TenantUser $membership,
        int $closureId,
        array $data
    ): array {
        $tenant = $this->resolveTenant($membership);
        $period = $this->resolveLocalPeriod(
            $tenant,
            (string) $data['start_at'],
            (string) $data['end_at']
        );

        $closure = DB::transaction(function () use (
            $tenant,
            $closureId,
            $data,
            $period
        ): StudioClosure {
            $this->lockTenant($tenant->id);

            $closure = StudioClosure::query()
                ->where('tenant_id', $tenant->id)
                ->whereKey($closureId)
                ->lockForUpdate()
                ->firstOrFail();

            $this->assertNoClosureOverlap(
                $tenant->id,
                $period['start_utc'],
                $period['end_utc'],
                $closure->id
            );

            $this->assertNoAppointmentConflict(
                $tenant->id,
                $period['start_utc'],
                $period['end_utc']
            );

            $closure->fill([
                'title' => trim((string) $data['title']),
                'type' => $data['type'],
                'start_at' => $period['start_utc'],
                'end_at' => $period['end_utc'],
                'reason' => $data['reason'] ?? null,
            ]);
            $closure->save();

            return $closure;
        }, 3);

        return $this->formatClosure(
            $closure,
            $tenant->timezone ?: config('app.timezone')
        );
    }

    public function deactivateClosure(
        TenantUser $membership,
        int $closureId
    ): array {
        $tenant = $this->resolveTenant($membership);

        $closure = DB::transaction(function () use (
            $tenant,
            $closureId
        ): StudioClosure {
            $this->lockTenant($tenant->id);

            $closure = StudioClosure::query()
                ->where('tenant_id', $tenant->id)
                ->whereKey($closureId)
                ->lockForUpdate()
                ->firstOrFail();

            $closure->is_active = false;
            $closure->save();

            return $closure;
        }, 3);

        return $this->formatClosure(
            $closure,
            $tenant->timezone ?: config('app.timezone')
        );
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

    private function lockTenant(int $tenantId): void
    {
        Tenant::query()
            ->whereKey($tenantId)
            ->lockForUpdate()
            ->firstOrFail();
    }

    private function normalizeBusinessHourData(array $data): array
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
                'La data di fine validità deve essere successiva o uguale alla data iniziale.'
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

    private function assertNoBusinessHourOverlap(
        int $tenantId,
        array $values,
        ?int $ignoreId = null
    ): void {
        $query = StudioBusinessHour::query()
            ->where('tenant_id', $tenantId)
            ->where('day_of_week', $values['day_of_week'])
            ->where('is_active', true)
            ->where('start_time', '<', $values['end_time'])
            ->where('end_time', '>', $values['start_time'])
            ->when(
                $ignoreId !== null,
                fn ($query) => $query->whereKeyNot($ignoreId)
            );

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

        if ($query->exists()) {
            $this->validationError(
                'start_time',
                'La fascia oraria si sovrappone a un’altra fascia attiva dello stesso giorno.'
            );
        }
    }

    /**
     * Verifica che gli appuntamenti operativi rientrino
     * negli orari attivi dello studio.
     *
     * Gli orari degli appuntamenti nel database sono UTC:
     * leggiamo i valori grezzi e li convertiamo esplicitamente
     * nel fuso orario dello studio.
     */
    private function assertAppointmentsFitBusinessHours(
        Tenant $tenant
    ): void {
        $timezone = $tenant->timezone ?: config('app.timezone');

        $businessHours = StudioBusinessHour::query()
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->orderBy('day_of_week')
            ->orderBy('start_time')
            ->get([
                'day_of_week',
                'start_time',
                'end_time',
                'effective_from',
                'effective_until',
            ]);

        $appointments = Appointment::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', [
                'scheduled',
                'confirmed',
                'checked_in',
                'in_progress',
            ])
            ->get([
                'id',
                'start_at',
                'end_at',
            ]);

        foreach ($appointments as $appointment) {
            $rawStart = $appointment->getRawOriginal('start_at');
            $rawEnd = $appointment->getRawOriginal('end_at');

            if (! $rawStart || ! $rawEnd) {
                continue;
            }

            // Il database contiene gli orari in UTC.
            // Non usiamo il cast Eloquent per evitare
            // interpretazioni legate al timezone PHP.
            $start = CarbonImmutable::parse(
                $rawStart,
                'UTC'
            )->setTimezone($timezone);

            $end = CarbonImmutable::parse(
                $rawEnd,
                'UTC'
            )->setTimezone($timezone);

            $date = $start->toDateString();
            $dayOfWeek = $start->dayOfWeek;

            $applicableHours = $businessHours->filter(
                function (StudioBusinessHour $hour) use (
                    $date,
                    $dayOfWeek
                ): bool {
                    if ((int) $hour->day_of_week !== $dayOfWeek) {
                        return false;
                    }

                    $effectiveFrom = $hour->effective_from
                        ?->toDateString();

                    $effectiveUntil = $hour->effective_until
                        ?->toDateString();

                    if (
                        $effectiveFrom !== null
                        && $date < $effectiveFrom
                    ) {
                        return false;
                    }

                    if (
                        $effectiveUntil !== null
                        && $date > $effectiveUntil
                    ) {
                        return false;
                    }

                    return true;
                }
            );

            // Compatibilità con appuntamenti precedenti
            // alla configurazione degli orari dello studio.
            if ($applicableHours->isEmpty()) {
                continue;
            }

            $fits = $applicableHours->contains(
                function (StudioBusinessHour $hour) use (
                    $start,
                    $end
                ): bool {
                    $slotStart = $start->startOfDay()
                        ->setTimeFromTimeString($hour->start_time);

                    $slotEnd = $start->startOfDay()
                        ->setTimeFromTimeString($hour->end_time);

                    return $start->greaterThanOrEqualTo($slotStart)
                        && $end->lessThanOrEqualTo($slotEnd);
                }
            );

            if (! $fits) {
                $this->validationError(
                    'business_hours',
                    'La modifica non è consentita: uno o più appuntamenti attivi non rientrerebbero più negli orari di apertura dello studio.'
                );
            }
        }
    }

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
            'start_local' => $start,
            'end_local' => $end,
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
                'Formato data non valido. Usa AAAA-MM-GG HH:MM.'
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

    private function assertNoClosureOverlap(
        int $tenantId,
        string $startUtc,
        string $endUtc,
        ?int $ignoreId = null
    ): void {
        $exists = StudioClosure::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->where('start_at', '<', $endUtc)
            ->where('end_at', '>', $startUtc)
            ->when(
                $ignoreId !== null,
                fn ($query) => $query->whereKeyNot($ignoreId)
            )
            ->exists();

        if ($exists) {
            $this->validationError(
                'start_at',
                'La chiusura si sovrappone a un’altra chiusura attiva.'
            );
        }
    }

    private function assertNoAppointmentConflict(
        int $tenantId,
        string $startUtc,
        string $endUtc
    ): void {
        $exists = Appointment::query()
            ->where('tenant_id', $tenantId)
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
                'Non puoi inserire questa chiusura: esistono appuntamenti attivi nell’intervallo selezionato.'
            );
        }
    }

    private function formatBusinessHour(
        StudioBusinessHour $businessHour
    ): array {
        return [
            'id' => $businessHour->id,
            'day_of_week' => $businessHour->day_of_week,
            'start_time' => $businessHour->start_time,
            'end_time' => $businessHour->end_time,
            'effective_from' => $businessHour->effective_from
                ?->toDateString(),
            'effective_until' => $businessHour->effective_until
                ?->toDateString(),
            'is_active' => $businessHour->is_active,
        ];
    }

    private function formatClosure(
        StudioClosure $closure,
        string $timezone
    ): array {
        return [
            'id' => $closure->id,
            'title' => $closure->title,
            'type' => $closure->type,
            'start_at' => $closure->start_at
                ?->setTimezone($timezone)
                ->toIso8601String(),
            'end_at' => $closure->end_at
                ?->setTimezone($timezone)
                ->toIso8601String(),
            'reason' => $closure->reason,
            'is_active' => $closure->is_active,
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
