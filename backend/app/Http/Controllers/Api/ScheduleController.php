<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Dentist;
use App\Models\DentistAvailability;
use App\Models\DentistTimeOff;
use App\Models\Room;
use App\Models\RoomBlock;
use App\Models\StudioBusinessHour;
use App\Models\StudioClosure;
use App\Models\Tenant;
use App\Models\TenantUser;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class ScheduleController extends Controller
{
    /**
     * Return schedule information for the active tenant.
     */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'from' => [
                'required',
                'date_format:Y-m-d',
            ],
            'to' => [
                'required',
                'date_format:Y-m-d',
                'after_or_equal:from',
            ],
            'dentist_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
            ],
        ]);

        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        if (! $membership instanceof TenantUser) {
            abort(
                500,
                'Il contesto dello studio non è stato inizializzato.'
            );
        }

        $membership->loadMissing([
            'tenant',
            'role',
        ]);

        $tenant = $membership->tenant;

        if (
            ! $tenant instanceof Tenant
            || $tenant->status !== 'active'
        ) {
            abort(403, 'Lo studio selezionato non è attivo.');
        }

        $timezone = $tenant->timezone ?: config('app.timezone');

        $from = CarbonImmutable::parse(
            $filters['from'],
            $timezone
        )->startOfDay();

        $to = CarbonImmutable::parse(
            $filters['to'],
            $timezone
        )->startOfDay();

        if ($from->diffInDays($to) > 61) {
            throw ValidationException::withMessages([
                'to' => [
                    'L’intervallo non può superare 62 giorni.',
                ],
            ]);
        }

        $fromUtc = $from->utc()->toDateTimeString();

        $endExclusiveUtc = $to
            ->addDay()
            ->utc()
            ->toDateTimeString();

        $tenantId = $tenant->id;

        /*
         * Professional scope.
         */
        $roleSlug = $membership->role?->slug;

        $professionalScope = in_array(
            $roleSlug,
            ['dentist', 'hygienist'],
            true
        );

        $dentistsQuery = Dentist::query()
            ->with([
                'tenantUser:id,user_id,status',
                'tenantUser.user:id,name',
            ])
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->whereHas(
                'tenantUser',
                fn ($query) => $query->where('status', 'active')
            );

        if ($professionalScope) {
            $ownDentistId = (int) Dentist::query()
                ->where('tenant_id', $tenantId)
                ->where('tenant_user_id', $membership->id)
                ->where('is_active', true)
                ->value('id');

            if ($ownDentistId <= 0) {
                abort(
                    403,
                    'Non hai un calendario professionale attivo.'
                );
            }

            if (
                isset($filters['dentist_id'])
                && (int) $filters['dentist_id'] !== $ownDentistId
            ) {
                abort(
                    403,
                    'Non puoi consultare il calendario di un altro professionista.'
                );
            }

            $dentistsQuery->whereKey($ownDentistId);
        } elseif (! empty($filters['dentist_id'])) {
            $dentistsQuery->whereKey(
                (int) $filters['dentist_id']
            );
        }

        $dentists = $dentistsQuery
            ->orderBy('id')
            ->get([
                'id',
                'tenant_user_id',
                'specialization',
                'calendar_color',
            ]);

        if (
            ! $professionalScope
            && isset($filters['dentist_id'])
            && $dentists->isEmpty()
        ) {
            throw ValidationException::withMessages([
                'dentist_id' => [
                    'Il professionista selezionato non appartiene allo studio attivo.',
                ],
            ]);
        }

        $dentistIds = $dentists->pluck('id');

        /*
         * Business hours.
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
            ->get()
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
            ->values();

        /*
         * Studio closures.
         */
        $closures = StudioClosure::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->where('start_at', '<', $endExclusiveUtc)
            ->where('end_at', '>', $fromUtc)
            ->orderBy('start_at')
            ->get()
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
                'is_active' => $closure->is_active,
            ])
            ->values();

        /*
         * Dentist availability.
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
            ->orderBy('start_time')
            ->get()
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
                'is_active' => $availability->is_active,
            ])
            ->values();

        /*
         * Time-off.
         *
         * Receptionists and assistants can see that a professional is
         * unavailable, but not the absence type or personal reason.
         */
        $timeOffQuery = DentistTimeOff::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('status', ['pending', 'approved'])
            ->whereIn('dentist_id', $dentistIds)
            ->where('start_at', '<', $endExclusiveUtc)
            ->where('end_at', '>', $fromUtc)
            ->orderBy('start_at');

        $canViewAbsenceDetails = in_array(
            $roleSlug,
            ['owner', 'admin', 'dentist', 'hygienist'],
            true
        );

        $timeOff = $timeOffQuery
            ->get()
            ->map(function (DentistTimeOff $absence) use (
                $timezone,
                $canViewAbsenceDetails
            ): array {
                $data = [
                    'id' => $absence->id,
                    'dentist_id' => $absence->dentist_id,
                    'status' => $absence->status,
                    'start_at' => $absence->start_at
                        ?->setTimezone($timezone)
                        ->toIso8601String(),
                    'end_at' => $absence->end_at
                        ?->setTimezone($timezone)
                        ->toIso8601String(),
                    'kind' => 'unavailable',
                ];

                if ($canViewAbsenceDetails) {
                    $data['type'] = $absence->type;
                    $data['reason'] = $absence->reason;
                }

                return $data;
            })
            ->values();

        /*
         * Rooms and room blocks.
         */
        $rooms = Room::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'type']);

        $roomBlocks = RoomBlock::query()
            ->with('room:id,name')
            ->where('tenant_id', $tenantId)
            ->where('status', 'active')
            ->where('start_at', '<', $endExclusiveUtc)
            ->where('end_at', '>', $fromUtc)
            ->orderBy('start_at')
            ->get()
            ->map(fn (RoomBlock $block): array => [
                'id' => $block->id,
                'room_id' => $block->room_id,
                'room_name' => $block->room?->name,
                'type' => $block->type,
                'reason' => $block->reason,
                'status' => $block->status,
                'start_at' => $block->start_at
                    ?->setTimezone($timezone)
                    ->toIso8601String(),
                'end_at' => $block->end_at
                    ?->setTimezone($timezone)
                    ->toIso8601String(),
            ])
            ->values();

        return response()->json([
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'timezone' => $timezone,
                'currency' => $tenant->currency,
            ],

            'filters' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'dentist_id' => $filters['dentist_id'] ?? null,
            ],

            'business_hours' => $businessHours,

            'closures' => $closures,

            'dentists' => $dentists
                ->map(fn (Dentist $dentist): array => [
                    'id' => $dentist->id,
                    'name' => $dentist->tenantUser?->user?->name
                        ?? 'Professionista',
                    'specialization' => $dentist->specialization,
                    'calendar_color' => $dentist->calendar_color,
                ])
                ->values(),

            'availabilities' => $availabilities,

            'time_off' => $timeOff,

            'rooms' => $rooms,

            'room_blocks' => $roomBlocks,
        ]);
    }
}