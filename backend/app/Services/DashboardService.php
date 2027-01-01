<?php

namespace App\Services;

use App\Models\Appointment;
use App\Models\AuditLog;
use App\Models\Dentist;
use App\Models\Invoice;
use App\Models\Notification;
use App\Models\Patient;
use App\Models\Payment;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DashboardService
{
    /**
     * Build the dashboard data for the authenticated user's active tenant.
     */
    public function build(User $user, array $filters = []): array
    {
        $tenant = $this->resolveTenant($user);

        $timezone = $tenant->timezone ?: config('app.timezone');

        $now = CarbonImmutable::now($timezone);

        $period = $filters['period'] ?? '30d';

        $start = match ($period) {
            '7d' => $now->startOfDay()->subDays(6),
            '90d' => $now->startOfDay()->subDays(89),
            '12m' => $now->startOfMonth()->subMonths(11),
            default => $now->startOfDay()->subDays(29),
        };

        $startUtc = $start
            ->utc()
            ->toDateTimeString();

        $endUtc = $now
            ->utc()
            ->toDateTimeString();

        $todayStartUtc = $now
            ->startOfDay()
            ->utc()
            ->toDateTimeString();

        $todayEndUtc = $now
            ->endOfDay()
            ->utc()
            ->toDateTimeString();

        $startDate = $start->toDateString();
        $endDate = $now->toDateString();

        $dentistId = isset($filters['dentist_id'])
            ? (int) $filters['dentist_id']
            : null;

        $this->validateDentistFilter($tenant, $dentistId);

        /*
        |--------------------------------------------------------------------------
        | Today's appointments
        |--------------------------------------------------------------------------
        */

        $todayAppointments = Appointment::query()
            ->where('tenant_id', $tenant->id)
            ->whereBetween('start_at', [
                $todayStartUtc,
                $todayEndUtc,
            ])
            ->when(
                $dentistId,
                fn ($query) => $query->where('dentist_id', $dentistId)
            );

        $todayCounts = (clone $todayAppointments)
            ->select('status')
            ->selectRaw('COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        $appointmentsToday = [
            'total' => (int) $todayCounts->sum(),
            'completed' => (int) $todayCounts->get('completed', 0),
            'cancelled' => (int) $todayCounts->get('cancelled', 0),
            'waiting' => (int) (
                $todayCounts->get('scheduled', 0)
                + $todayCounts->get('confirmed', 0)
                + $todayCounts->get('checked_in', 0)
            ),
            'in_progress' => (int) $todayCounts->get('in_progress', 0),
            'no_show' => (int) $todayCounts->get('no_show', 0),
        ];

        /*
        |--------------------------------------------------------------------------
        | Patients
        |--------------------------------------------------------------------------
        */

        $patientsTotal = Patient::query()
            ->where('tenant_id', $tenant->id)
            ->count();

        $newPatients = Patient::query()
            ->where('tenant_id', $tenant->id)
            ->whereBetween('created_at', [
                $startUtc,
                $endUtc,
            ])
            ->count();

        /*
        |--------------------------------------------------------------------------
        | Revenue, collections and outstanding invoices
        |--------------------------------------------------------------------------
        */

        $revenueStatuses = [
            'issued',
            'partially_paid',
            'paid',
            'overdue',
        ];


$revenueQuery = Invoice::query()
    ->where('tenant_id', $tenant->id)
    ->whereIn('status', $revenueStatuses)
    ->whereDate('issue_date', '>=', $startDate)
    ->whereDate('issue_date', '<=', $endDate);


        $revenueTotal = (float) (clone $revenueQuery)->sum('total');

        $collectionsTotal = (float) Payment::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'completed')
            ->whereBetween('paid_at', [
                $startUtc,
                $endUtc,
            ])
            ->sum('amount');

        $outstandingInvoices = Invoice::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', [
                'issued',
                'partially_paid',
                'overdue',
            ])
            ->get([
                'total',
                'amount_paid',
            ]);

        $receivableTotal = $outstandingInvoices->sum(
            fn (Invoice $invoice): float => max(
                0,
                (float) $invoice->total - (float) $invoice->amount_paid
            )
        );

        /*
        |--------------------------------------------------------------------------
        | Chart buckets
        |--------------------------------------------------------------------------
        */

        $monthly = $period === '12m';

        $chart = $this->createChartBuckets(
            $start,
            $now,
            $monthly
        );

        $appointmentDaily = Appointment::query()
            ->where('tenant_id', $tenant->id)
            ->whereBetween('start_at', [
                $startUtc,
                $endUtc,
            ])
            ->when(
                $dentistId,
                fn ($query) => $query->where('dentist_id', $dentistId)
            )
            ->selectRaw('DATE(start_at) as bucket_date, COUNT(*) as aggregate')
            ->groupBy('bucket_date')
            ->get();

        $cancellationDaily = Appointment::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'cancelled')
            ->whereBetween('start_at', [
                $startUtc,
                $endUtc,
            ])
            ->when(
                $dentistId,
                fn ($query) => $query->where('dentist_id', $dentistId)
            )
            ->selectRaw('DATE(start_at) as bucket_date, COUNT(*) as aggregate')
            ->groupBy('bucket_date')
            ->get();


$revenueDaily = (clone $revenueQuery)
    ->selectRaw('DATE(issue_date) as bucket_date, SUM(total) as aggregate')
    ->groupByRaw('DATE(issue_date)')
    ->get();


        $collectionsDaily = Payment::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'completed')
            ->whereBetween('paid_at', [
                $startUtc,
                $endUtc,
            ])
            ->selectRaw('DATE(paid_at) as bucket_date, SUM(amount) as aggregate')
            ->groupBy('bucket_date')
            ->get();

        $this->applyDailyValues(
            $chart,
            $appointmentDaily,
            'appointments',
            $monthly
        );

        $this->applyDailyValues(
            $chart,
            $cancellationDaily,
            'cancellations',
            $monthly
        );

        $this->applyDailyValues(
            $chart,
            $revenueDaily,
            'revenue',
            $monthly
        );

        $this->applyDailyValues(
            $chart,
            $collectionsDaily,
            'collections',
            $monthly
        );

        /*
        |--------------------------------------------------------------------------
        | Most frequent treatments
        |--------------------------------------------------------------------------
        */

        $topTreatments = DB::table('appointment_treatments as apt')
            ->join('appointments as a', function ($join) {
                $join->on('a.id', '=', 'apt.appointment_id')
                    ->on('a.tenant_id', '=', 'apt.tenant_id');
            })
            ->join('treatments as t', function ($join) {
                $join->on('t.id', '=', 'apt.treatment_id')
                    ->on('t.tenant_id', '=', 'apt.tenant_id');
            })
            ->where('a.tenant_id', $tenant->id)
            ->whereBetween('a.start_at', [
                $startUtc,
                $endUtc,
            ])
            ->when(
                $dentistId,
                fn ($query) => $query->where('a.dentist_id', $dentistId)
            )
            ->select('t.id', 't.name')
            ->selectRaw('SUM(apt.quantity) as quantity')
            ->groupBy('t.id', 't.name')
            ->orderByDesc('quantity')
            ->limit(5)
            ->get()
            ->map(fn ($item) => [
                'id' => $item->id,
                'name' => $item->name,
                'quantity' => (int) $item->quantity,
            ])
            ->values();

        /*
        |--------------------------------------------------------------------------
        | Upcoming appointments
        |--------------------------------------------------------------------------
        */

        $upcomingAppointments = Appointment::query()
            ->with([
                'patient:id,first_name,last_name',
                'dentist:id,tenant_user_id',
                'dentist.tenantUser:id,user_id',
                'dentist.tenantUser.user:id,name',
                'room:id,name',
            ])
            ->where('tenant_id', $tenant->id)
            ->where('start_at', '>=', $endUtc)
            ->whereIn('status', [
                'scheduled',
                'confirmed',
                'checked_in',
                'in_progress',
            ])
            ->when(
                $dentistId,
                fn ($query) => $query->where('dentist_id', $dentistId)
            )
            ->orderBy('start_at')
            ->limit(5)
            ->get()
            ->map(function (Appointment $appointment) use ($timezone) {
                return [
                    'id' => $appointment->id,
                    'patient' => trim(
                        ($appointment->patient?->first_name ?? '')
                        . ' '
                        . ($appointment->patient?->last_name ?? '')
                    ),
                    'dentist' => $appointment->dentist
                        ?->tenantUser
                        ?->user
                        ?->name,
                    'room' => $appointment->room?->name,
                    'title' => $appointment->title,
                    'status' => $appointment->status,
                    'start_at' => $appointment->start_at
                        ?->setTimezone($timezone)
                        ->toIso8601String(),
                    'end_at' => $appointment->end_at
                        ?->setTimezone($timezone)
                        ->toIso8601String(),
                ];
            })
            ->values();

        /*
        |--------------------------------------------------------------------------
        | Recent activity
        |--------------------------------------------------------------------------
        */

        $recentActivity = AuditLog::query()
            ->with('user:id,name')
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('created_at')
            ->limit(6)
            ->get()
            ->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'event' => $log->event,
                'user' => $log->user?->name ?? 'Sistema',
                'created_at' => $log->created_at?->toIso8601String(),
            ])
            ->values();

        /*
        |--------------------------------------------------------------------------
        | Notifications
        |--------------------------------------------------------------------------
        */

        $notificationQuery = Notification::query()
            ->where('tenant_id', $tenant->id)
            ->where(function ($query) use ($user) {
                $query->whereNull('user_id')
                    ->orWhere('user_id', $user->id);
            })
            ->where(function ($query) use ($now) {
                $query->whereNull('expires_at')
                    ->orWhere('expires_at', '>', $now->utc());
            });

        $unreadNotifications = (clone $notificationQuery)
            ->whereNull('read_at')
            ->count();

        $notifications = (clone $notificationQuery)
            ->orderByDesc('created_at')
            ->limit(5)
            ->get()
            ->map(fn (Notification $notification) => [
                'id' => $notification->id,
                'type' => $notification->type,
                'title' => $notification->title,
                'message' => $notification->message,
                'read_at' => $notification->read_at?->toIso8601String(),
                'created_at' => $notification->created_at?->toIso8601String(),
            ])
            ->values();

        /*
        |--------------------------------------------------------------------------
        | Available dentists
        |--------------------------------------------------------------------------
        */

        $dentists = Dentist::query()
            ->with('tenantUser.user:id,name')
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->orderBy('id')
            ->get([
                'id',
                'tenant_user_id',
                'specialization',
                'calendar_color',
            ])
            ->map(fn (Dentist $dentist) => [
                'id' => $dentist->id,
                'name' => $dentist->tenantUser?->user?->name ?? 'Professionista',
                'specialization' => $dentist->specialization,
                'calendar_color' => $dentist->calendar_color,
            ])
            ->values();

        return [
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'currency' => $tenant->currency,
                'timezone' => $timezone,
            ],

            'filters' => [
                'period' => $period,
                'dentist_id' => $dentistId,
                'from' => $startDate,
                'to' => $endDate,
                'available_periods' => [
                    '7d',
                    '30d',
                    '90d',
                    '12m',
                ],
            ],

            'appointments_today' => $appointmentsToday,

            'patients' => [
                'total' => $patientsTotal,
                'new_in_period' => $newPatients,
            ],

            'finances' => [
                'revenue' => round($revenueTotal, 2),
                'collections' => round($collectionsTotal, 2),
                'receivable' => round((float) $receivableTotal, 2),
                'currency' => $tenant->currency,
            ],

            'chart' => array_values($chart),

            'top_treatments' => $topTreatments,

            'upcoming_appointments' => $upcomingAppointments,

            'recent_activity' => $recentActivity,

            'notifications' => [
                'unread_count' => $unreadNotifications,
                'items' => $notifications,
            ],

            'dentists' => $dentists,
        ];
    }

    /**
     * Resolve the authenticated user's active tenant.
     */
    private function resolveTenant(User $user): Tenant
    {
        $memberships = $user->tenantUsers()
            ->with('tenant')
            ->where('status', 'active')
            ->get()
            ->filter(
                fn (TenantUser $membership) =>
                    $membership->tenant?->status === 'active'
            )
            ->values();

        if ($memberships->isEmpty()) {
            abort(403, 'Non hai uno studio attivo associato al tuo account.');
        }

        if ($memberships->count() > 1) {
            abort(
                409,
                'Il tuo account appartiene a più studi. Seleziona uno studio attivo.'
            );
        }

        return $memberships->first()->tenant;
    }

    /**
     * Ensure that a requested dentist belongs to the active tenant.
     */
    private function validateDentistFilter(
        Tenant $tenant,
        ?int $dentistId
    ): void {
        if ($dentistId === null) {
            return;
        }

        $exists = Dentist::query()
            ->where('tenant_id', $tenant->id)
            ->where('id', $dentistId)
            ->exists();

        if (! $exists) {
            throw ValidationException::withMessages([
                'dentist_id' => [
                    'Il professionista selezionato non appartiene allo studio attivo.',
                ],
            ]);
        }
    }

    /**
     * Create daily or monthly chart buckets.
     */
    private function createChartBuckets(
        CarbonImmutable $start,
        CarbonImmutable $now,
        bool $monthly
    ): array {
        $cursor = $monthly
            ? $start->startOfMonth()
            : $start->startOfDay();

        $lastBucket = $monthly
            ? $now->startOfMonth()
            : $now->startOfDay();

        $chart = [];

        while ($cursor->lessThanOrEqualTo($lastBucket)) {
            $key = $cursor->format($monthly ? 'Y-m' : 'Y-m-d');

            $chart[$key] = [
                'date' => $key,
                'appointments' => 0,
                'cancellations' => 0,
                'revenue' => 0.0,
                'collections' => 0.0,
            ];

            $cursor = $monthly
                ? $cursor->addMonth()
                : $cursor->addDay();
        }

        return $chart;
    }

    /**
     * Apply daily database aggregates to the chart buckets.
     */
    private function applyDailyValues(
        array &$chart,
        Collection $rows,
        string $field,
        bool $monthly
    ): void {
        foreach ($rows as $row) {
            $date = (string) $row->bucket_date;

            $key = $monthly
                ? substr($date, 0, 7)
                : $date;

            if (isset($chart[$key])) {
                $chart[$key][$field] = (float) $row->aggregate;
            }
        }
    }
}
