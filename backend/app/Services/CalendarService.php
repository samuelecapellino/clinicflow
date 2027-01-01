<?php

namespace App\Services;

use App\Models\Appointment;
use App\Models\Dentist;
use App\Models\DentistAvailability;
use App\Models\DentistTimeOff;
use App\Models\Room;
use App\Models\RoomBlock;
use App\Models\StudioBusinessHour;
use App\Models\StudioClosure;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\Treatment;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;

class CalendarService
{
    /**
     * Return appointments and supporting data for a tenant calendar.
     */
    public function getCalendar(
        TenantUser $membership,
        array $filters
    ): array {
        $tenant = $membership->tenant;

        if (! $tenant instanceof Tenant || $tenant->status !== 'active') {
            abort(403, 'Lo studio selezionato non è attivo.');
        }

        $timezone = $tenant->timezone ?: config('app.timezone');

        $from = CarbonImmutable::parse($filters['from'], $timezone)
            ->startOfDay();

        $to = CarbonImmutable::parse($filters['to'], $timezone)
            ->startOfDay();

        if ($from->diffInDays($to) > 61) {
            throw ValidationException::withMessages([
                'to' => [
                    'L’intervallo del calendario non può superare 62 giorni.',
                ],
            ]);
        }

        // The end boundary is exclusive to include the entire final local day.
        $endExclusive = $to->addDay();

        // Convert local studio dates to UTC for database queries.
        $fromUtc = $from->utc()->toDateTimeString();
        $endExclusiveUtc = $endExclusive->utc()->toDateTimeString();

        $tenantId = $tenant->id;

        $dentistId = isset($filters['dentist_id'])
            ? (int) $filters['dentist_id']
            : null;

        $roomId = isset($filters['room_id'])
            ? (int) $filters['room_id']
            : null;

        $treatmentId = isset($filters['treatment_id'])
            ? (int) $filters['treatment_id']
            : null;

        $status = $filters['status'] ?? null;

        /*
         * Dentists and hygienists can access only their own calendar.
         */
        $membership->loadMissing('role');

        $scopedDentistId = null;

        if (in_array(
            $membership->role?->slug,
            ['dentist', 'hygienist'],
            true
        )) {
            $scopedDentistId = Dentist::query()
                ->where('tenant_id', $tenantId)
                ->where('tenant_user_id', $membership->id)
                ->where('is_active', true)
                ->value('id');

            if ($scopedDentistId === null) {
                abort(
                    403,
                    'Non hai un calendario professionale attivo associato al tuo account.'
                );
            }

            $scopedDentistId = (int) $scopedDentistId;

            // Prevent access to another professional's calendar.
            if (
                $dentistId !== null
                && $dentistId !== $scopedDentistId
            ) {
                abort(
                    403,
                    'Non puoi consultare il calendario di un altro professionista.'
                );
            }

            // Force the calendar query to use the authenticated professional.
            $dentistId = $scopedDentistId;
        }

        $this->validateTenantFilters(
            $tenantId,
            $dentistId,
            $roomId,
            $treatmentId
        );

        /*
         * Appointments
         */
        $appointments = Appointment::query()
            ->with([
                'patient:id,first_name,last_name',
                'dentist:id,tenant_user_id,specialization,calendar_color',
                'dentist.tenantUser:id,user_id,status',
                'dentist.tenantUser.user:id,name',
                'room:id,name',
                'appointmentTreatments.treatment:id,name',
                'equipments:id,tenant_id,room_id,code,name,status',
            ])
            ->where('tenant_id', $tenantId)

            // Include appointments overlapping the requested interval.
            ->where('start_at', '<', $endExclusiveUtc)
            ->where('end_at', '>', $fromUtc)

            ->when(
                $dentistId !== null,
                fn (Builder $query) => $query->where(
                    'dentist_id',
                    $dentistId
                )
            )
            ->when(
                $roomId !== null,
                fn (Builder $query) => $query->where(
                    'room_id',
                    $roomId
                )
            )
            ->when(
                $status !== null,
                fn (Builder $query) => $query->where('status', $status)
            )
            ->when(
                $treatmentId !== null,
                fn (Builder $query) => $query->whereHas(
                    'appointmentTreatments',
                    fn (Builder $treatmentQuery) => $treatmentQuery
                        ->where('tenant_id', $tenantId)
                        ->where('treatment_id', $treatmentId)
                )
            )
            ->orderBy('start_at')
            ->get();

        $appointmentsData = $appointments
            ->map(function (Appointment $appointment) use ($timezone): array {
                $patientName = trim(
                    ($appointment->patient?->first_name ?? '')
                    . ' '
                    . ($appointment->patient?->last_name ?? '')
                );

                return [
                    'id' => $appointment->id,
                    'title' => $appointment->title ?: $patientName,

                    'start_at' => $appointment->start_at
                        ?->setTimezone($timezone)
                        ->toIso8601String(),

                    'end_at' => $appointment->end_at
                        ?->setTimezone($timezone)
                        ->toIso8601String(),

                    'status' => $appointment->status,

                    'patient' => [
                        'id' => $appointment->patient?->id,
                        'name' => $patientName,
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
                            'room_id' => $equipment->room_id,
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
                        ])
                        ->values()
                        ->all(),
                ];
            })
            ->values()
            ->all();

        /*
         * Dentists
         *
         * Dentists and hygienists receive only their own professional record.
         * Other authorized roles receive all active professionals.
         */
        $dentists = Dentist::query()
            ->with([
                'tenantUser:id,user_id,status',
                'tenantUser.user:id,name',
            ])
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->whereHas(
                'tenantUser',
                fn (Builder $query) => $query->where('status', 'active')
            )
            ->when(
                $scopedDentistId !== null,
                fn (Builder $query) => $query->whereKey($scopedDentistId)
            )
            ->orderBy('id')
            ->get([
                'id',
                'tenant_user_id',
                'specialization',
                'calendar_color',
            ]);

        $dentistIds = $dentists->pluck('id');

        $dentistsData = $dentists
            ->map(fn (Dentist $dentist): array => [
                'id' => $dentist->id,
                'name' => $dentist->tenantUser?->user?->name
                    ?? 'Professionista',
                'specialization' => $dentist->specialization,
                'calendar_color' => $dentist->calendar_color,
            ])
            ->values()
            ->all();

        /*
         * Rooms
         */
        $roomsData = Room::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'type'])
            ->map(fn (Room $room): array => [
                'id' => $room->id,
                'name' => $room->name,
                'code' => $room->code,
                'type' => $room->type,
            ])
            ->values()
            ->all();

        /*
         * Treatments
         */
        $treatmentsData = Treatment::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'duration_minutes', 'price'])
            ->map(fn (Treatment $treatment): array => [
                'id' => $treatment->id,
                'name' => $treatment->name,
                'duration_minutes' => $treatment->duration_minutes,
                'price' => (float) $treatment->price,
            ])
            ->values()
            ->all();

        /*
         * Dentist availability
         */
        $availabilities = DentistAvailability::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->whereIn('dentist_id', $dentistIds)
            ->where(function ($query) use ($to) {
                $query->whereNull('effective_from')
                    ->orWhereDate(
                        'effective_from',
                        '<=',
                        $to->toDateString()
                    );
            })
            ->where(function ($query) use ($from) {
                $query->whereNull('effective_until')
                    ->orWhereDate(
                        'effective_until',
                        '>=',
                        $from->toDateString()
                    );
            })
            ->orderBy('dentist_id')
            ->orderBy('day_of_week')
            ->get([
                'id',
                'dentist_id',
                'day_of_week',
                'start_time',
                'end_time',
                'effective_from',
                'effective_until',
            ])
            ->map(fn (DentistAvailability $availability): array => [
                'id' => $availability->id,
                'dentist_id' => $availability->dentist_id,
                'day_of_week' => $availability->day_of_week,
                'start_time' => $availability->start_time,
                'end_time' => $availability->end_time,

                'effective_from' => $availability->effective_from
                    ?->toDateString(),

                'effective_until' => $availability->effective_until
                    ?->toDateString(),
            ])
            ->values()
            ->all();

        /*
         * Approved dentist time off
         *
         * Absence reasons and sensitive types are not exposed in the
         * general calendar response.
         */
        $timeOff = DentistTimeOff::query()
            ->where('tenant_id', $tenantId)
            ->where('status', 'approved')
            ->whereIn('dentist_id', $dentistIds)
            ->where('start_at', '<', $endExclusiveUtc)
            ->where('end_at', '>', $fromUtc)
            ->orderBy('start_at')
            ->get([
                'id',
                'dentist_id',
                'start_at',
                'end_at',
            ])
            ->map(fn (DentistTimeOff $absence): array => [
                'id' => $absence->id,
                'dentist_id' => $absence->dentist_id,

                'start_at' => $absence->start_at
                    ?->setTimezone($timezone)
                    ->toIso8601String(),

                'end_at' => $absence->end_at
                    ?->setTimezone($timezone)
                    ->toIso8601String(),

                'kind' => 'unavailable',
            ])
            ->values()
            ->all();

        /*
         * Studio business hours.
         */
        $businessHours = StudioBusinessHour::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->where(function ($query) use ($to) {
                $query->whereNull('effective_from')
                    ->orWhereDate(
                        'effective_from',
                        '<=',
                        $to->toDateString()
                    );
            })
            ->where(function ($query) use ($from) {
                $query->whereNull('effective_until')
                    ->orWhereDate(
                        'effective_until',
                        '>=',
                        $from->toDateString()
                    );
            })
            ->orderBy('day_of_week')
            ->orderBy('start_time')
            ->get([
                'id',
                'day_of_week',
                'start_time',
                'end_time',
                'effective_from',
                'effective_until',
                'is_active',
            ])
            ->map(fn (StudioBusinessHour $hour): array => [
                'id' => $hour->id,
                'day_of_week' => $hour->day_of_week,
                'start_time' => $hour->start_time,
                'end_time' => $hour->end_time,
                'effective_from' => $hour->effective_from
                    ?->toDateString(),
                'effective_until' => $hour->effective_until
                    ?->toDateString(),
                'is_active' => $hour->is_active,
            ])
            ->values()
            ->all();

        /*
         * Active studio closures and holidays.
         */
        $closures = StudioClosure::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->where('start_at', '<', $endExclusiveUtc)
            ->where('end_at', '>', $fromUtc)
            ->orderBy('start_at')
            ->get([
                'id',
                'title',
                'type',
                'start_at',
                'end_at',
                'reason',
            ])
            ->map(fn (StudioClosure $closure): array => [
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
            ])
            ->values()
            ->all();

        /*
         * Active temporary room blocks.
         */
        $roomBlocks = RoomBlock::query()
            ->with('room:id,name')
            ->where('tenant_id', $tenantId)
            ->where('status', 'active')
            ->where('start_at', '<', $endExclusiveUtc)
            ->where('end_at', '>', $fromUtc)
            ->orderBy('start_at')
            ->get([
                'id',
                'room_id',
                'type',
                'reason',
                'start_at',
                'end_at',
            ])
            ->map(fn (RoomBlock $block): array => [
                'id' => $block->id,
                'room_id' => $block->room_id,
                'room_name' => $block->room?->name,
                'type' => $block->type,
                'reason' => $block->reason,

                'start_at' => $block->start_at
                    ?->setTimezone($timezone)
                    ->toIso8601String(),

                'end_at' => $block->end_at
                    ?->setTimezone($timezone)
                    ->toIso8601String(),
            ])
            ->values()
            ->all();

        return [
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'timezone' => $timezone,
                'currency' => $tenant->currency,
            ],

            'filters' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'dentist_id' => $dentistId,
                'room_id' => $roomId,
                'treatment_id' => $treatmentId,
                'status' => $status,
            ],

            'appointments' => $appointmentsData,
            'dentists' => $dentistsData,
            'rooms' => $roomsData,
            'treatments' => $treatmentsData,
            'availabilities' => $availabilities,
            'time_off' => $timeOff,
            'business_hours' => $businessHours,
            'closures' => $closures,
            'room_blocks' => $roomBlocks,
        ];
    }

    /**
     * Ensure that selected filters belong to the authenticated tenant.
     */
    private function validateTenantFilters(
        int $tenantId,
        ?int $dentistId,
        ?int $roomId,
        ?int $treatmentId
    ): void {
        if (
            $dentistId !== null
            && ! Dentist::query()
                ->where('tenant_id', $tenantId)
                ->whereKey($dentistId)
                ->exists()
        ) {
            throw ValidationException::withMessages([
                'dentist_id' => [
                    'Il professionista selezionato non appartiene allo studio attivo.',
                ],
            ]);
        }

        if (
            $roomId !== null
            && ! Room::query()
                ->where('tenant_id', $tenantId)
                ->whereKey($roomId)
                ->exists()
        ) {
            throw ValidationException::withMessages([
                'room_id' => [
                    'La sala selezionata non appartiene allo studio attivo.',
                ],
            ]);
        }

        if (
            $treatmentId !== null
            && ! Treatment::query()
                ->where('tenant_id', $tenantId)
                ->whereKey($treatmentId)
                ->exists()
        ) {
            throw ValidationException::withMessages([
                'treatment_id' => [
                    'Il trattamento selezionato non appartiene allo studio attivo.',
                ],
            ]);
        }
    }
}