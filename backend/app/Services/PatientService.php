<?php

namespace App\Services;

use App\Models\Dentist;
use App\Models\Patient;
use App\Models\Tenant;
use App\Models\TenantUser;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PatientService
{
    private const PROFESSIONAL_ROLES = [
        'dentist',
        'hygienist',
    ];

    private const ACTIVE_APPOINTMENT_STATUSES = [
        'scheduled',
        'confirmed',
        'checked_in',
        'in_progress',
    ];

    /**
     * Return a paginated patient directory with CRM summary data.
     */
    public function index(
        TenantUser $membership,
        array $filters
    ): array {
        $membership->loadMissing('role');

        $tenantId = (int) $membership->tenant_id;
        $ownDentistId = $this->professionalDentistId($membership);

        $query = Patient::query()
            ->with([
                'referenceDentist.tenantUser.user:id,name',
            ])
            ->where('tenant_id', $tenantId);

        $this->applyProfessionalScope(
            $query,
            $tenantId,
            $ownDentistId
        );

        $status = $filters['status'] ?? 'active';

        if ($status === 'archived') {
            $query->withTrashed()
                ->where(function (Builder $builder) {
                    $builder->whereNotNull('deleted_at')
                        ->orWhere('is_active', false);
                });
        } elseif ($status === 'all') {
            $query->withTrashed();
        } else {
            $query->whereNull('deleted_at')
                ->where('is_active', true);
        }

        if (! empty($filters['search'])) {
            $search = trim($filters['search']);

            $query->where(function (Builder $builder) use ($search) {
                $builder
                    ->where('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('patient_number', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        if (! empty($filters['dentist_id'])) {
            $query->where(
                'reference_dentist_id',
                (int) $filters['dentist_id']
            );
        }

        $sortBy = $filters['sort_by'] ?? 'last_name';
        $sortDirection = $filters['sort_direction'] ?? 'asc';

        $allowedSortColumns = [
            'patient_number',
            'first_name',
            'last_name',
            'date_of_birth',
            'created_at',
        ];

        if (! in_array($sortBy, $allowedSortColumns, true)) {
            $sortBy = 'last_name';
        }

        $query->orderBy($sortBy, $sortDirection)
            ->orderBy('id');

        $perPage = (int) ($filters['per_page'] ?? 15);
        $perPage = max(5, min(100, $perPage));

        $patients = $query
            ->paginate($perPage)
            ->withQueryString()
            ->through(
                fn (Patient $patient): array => $this->listItem($patient)
            );

        $summaryQuery = Patient::withTrashed()
            ->where('tenant_id', $tenantId);

        $this->applyProfessionalScope(
            $summaryQuery,
            $tenantId,
            $ownDentistId
        );

        $summary = [
            'active' => (clone $summaryQuery)
                ->whereNull('deleted_at')
                ->where('is_active', true)
                ->count(),

            'new_this_month' => (clone $summaryQuery)
                ->whereNull('deleted_at')
                ->where('is_active', true)
                ->where('created_at', '>=', now()->startOfMonth())
                ->count(),

            'archived' => (clone $summaryQuery)
                ->where(function (Builder $builder) {
                    $builder->whereNotNull('deleted_at')
                        ->orWhere('is_active', false);
                })
                ->count(),
        ];

         $roleSlug = $membership->role?->slug;

        $capabilities = [
            'create' => in_array($roleSlug, [
                'owner',
                'admin',
                'dentist',
                'hygienist',
                'receptionist',
            ], true),

            'update' => in_array($roleSlug, [
                'owner',
                'admin',
                'dentist',
                'hygienist',
                'receptionist',
            ], true),

            'archive' => in_array($roleSlug, [
                'owner',
                'admin',
            ], true),

            'restore' => in_array($roleSlug, [
                'owner',
                'admin',
            ], true),
        ];

            $dentistOptionsQuery = Dentist::query()
            ->with('tenantUser.user:id,name')
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->whereHas(
                'tenantUser',
                fn (Builder $query) => $query->where('status', 'active')
            )
            ->orderBy('id');

        if ($ownDentistId !== null) {
            $dentistOptionsQuery->whereKey($ownDentistId);
        }

        $dentists = $dentistOptionsQuery
            ->get()
            ->map(fn (Dentist $dentist): array => [
                'id' => $dentist->id,
                'name' => $dentist->tenantUser?->user?->name
                    ?? 'Professionista',
            ])
            ->values();

        return [
            'patients' => $patients,
            'summary' => $summary,
            'dentists' => $dentists,
            'capabilities' => $capabilities,
        ];
    }

    /**
     * Return the administrative patient profile and recent appointments.
     *
     * Clinical records, odontograms and clinical documents are
     * deliberately excluded from this CRM response.
     */
    public function show(
        TenantUser $membership,
        int $patientId
    ): array {
        $tenantId = (int) $membership->tenant_id;

        $patient = Patient::withTrashed()
            ->with([
                'referenceDentist.tenantUser.user:id,name',
            ])
            ->where('tenant_id', $tenantId)
            ->findOrFail($patientId);

        $this->assertPatientAccess($membership, $patient);

        $appointmentsQuery = $patient->appointments()
            ->where('tenant_id', $tenantId);

        $appointmentsTotal = (clone $appointmentsQuery)->count();

        $upcomingAppointments = (clone $appointmentsQuery)
            ->where('start_at', '>=', now('UTC'))
            ->whereIn('status', self::ACTIVE_APPOINTMENT_STATUSES)
            ->count();

        $appointments = $appointmentsQuery
            ->with([
                'dentist.tenantUser.user:id,name',
                'room:id,name',
            ])
            ->orderByDesc('start_at')
            ->limit(15)
            ->get()
            ->map(fn ($appointment): array => [
                'id' => $appointment->id,
                'title' => $appointment->title,
                'start_at' => $appointment->start_at?->toIso8601String(),
                'end_at' => $appointment->end_at?->toIso8601String(),
                'status' => $appointment->status,
                'dentist_name' => $appointment->dentist
                    ?->tenantUser?->user?->name,
                'room_name' => $appointment->room?->name,
            ])
            ->values();

        return [
            'patient' => $this->detailItem($patient),

            'summary' => [
                'appointments_total' => $appointmentsTotal,
                'upcoming_appointments' => $upcomingAppointments,
            ],

            'appointments' => $appointments,
        ];
    }

    /**
     * Create a patient with an automatically generated tenant number.
     */
    public function create(
        TenantUser $membership,
        array $data
    ): Patient {
        $tenantId = (int) $membership->tenant_id;

        return DB::transaction(function () use (
            $membership,
            $tenantId,
            $data
        ): Patient {
            Tenant::query()
                ->whereKey($tenantId)
                ->lockForUpdate()
                ->firstOrFail();

            $referenceDentistId = $this->resolveReferenceDentist(
                $membership,
                $data['reference_dentist_id'] ?? null
            );

            $patient = Patient::create([
                ...Arr::only($data, [
                    'first_name',
                    'last_name',
                    'email',
                    'phone',
                    'date_of_birth',
                    'gender',
                    'address',
                    'city',
                    'postal_code',
                    'emergency_contact_name',
                    'emergency_contact_phone',
                    'administrative_notes',
                ]),

                'tenant_id' => $tenantId,
                'reference_dentist_id' => $referenceDentistId,
                'patient_number' => $this->nextPatientNumber($tenantId),
                'is_active' => true,
            ]);

            return $patient->load([
                'referenceDentist.tenantUser.user:id,name',
            ]);
        });
    }

    /**
     * Update an active patient.
     */
    public function update(
        TenantUser $membership,
        int $patientId,
        array $data
    ): Patient {
        $tenantId = (int) $membership->tenant_id;

        return DB::transaction(function () use (
            $membership,
            $tenantId,
            $patientId,
            $data
        ): Patient {
            $patient = Patient::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($patientId);

            $this->assertPatientAccess($membership, $patient);

            $requestedDentistId = array_key_exists(
                'reference_dentist_id',
                $data
            )
                ? $data['reference_dentist_id']
                : $patient->reference_dentist_id;

            $referenceDentistId = $this->resolveReferenceDentist(
                $membership,
                $requestedDentistId
            );

            $patient->fill(Arr::only($data, [
                'first_name',
                'last_name',
                'email',
                'phone',
                'date_of_birth',
                'gender',
                'address',
                'city',
                'postal_code',
                'emergency_contact_name',
                'emergency_contact_phone',
                'administrative_notes',
            ]));

            $patient->reference_dentist_id = $referenceDentistId;

            $patient->save();

            return $patient->load([
                'referenceDentist.tenantUser.user:id,name',
            ]);
        });
    }

    /**
     * Archive a patient without permanently deleting the record.
     */
    public function archive(
        TenantUser $membership,
        int $patientId
    ): void {
        $tenantId = (int) $membership->tenant_id;

        DB::transaction(function () use (
            $membership,
            $tenantId,
            $patientId
        ): void {
            $patient = Patient::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($patientId);

            $this->assertPatientAccess($membership, $patient);

            $hasUpcomingAppointments = $patient->appointments()
                ->where('tenant_id', $tenantId)
                ->whereIn('status', self::ACTIVE_APPOINTMENT_STATUSES)
                ->where('start_at', '>=', now('UTC'))
                ->exists();

            if ($hasUpcomingAppointments) {
                throw ValidationException::withMessages([
                    'patient' => [
                        'Impossibile archiviare il paziente: sono presenti appuntamenti futuri ancora operativi.',
                    ],
                ]);
            }

            $patient->is_active = false;
            $patient->save();

            $patient->delete();
        });
    }

    /**
     * Restore a previously archived patient.
     */
    public function restore(
        TenantUser $membership,
        int $patientId
    ): Patient {
        $tenantId = (int) $membership->tenant_id;

        return DB::transaction(function () use (
            $membership,
            $tenantId,
            $patientId
        ): Patient {
            $patient = Patient::withTrashed()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($patientId);

            if (! $patient->trashed()) {
                throw ValidationException::withMessages([
                    'patient' => [
                        'Il paziente non risulta archiviato.',
                    ],
                ]);
            }

            $patient->restore();

            $patient->is_active = true;
            $patient->save();

            $this->assertPatientAccess($membership, $patient);

            return $patient->load([
                'referenceDentist.tenantUser.user:id,name',
            ]);
        });
    }

    /**
     * Generate a unique, sequential number within a tenant.
     *
     * The tenant row is locked during creation, serializing concurrent
     * patient creation requests for the same studio.
     */
    private function nextPatientNumber(int $tenantId): string
    {
        $sequence = Patient::withTrashed()
            ->where('tenant_id', $tenantId)
            ->count() + 1;

        do {
            $number = sprintf(
                'CF-%d-%06d',
                $tenantId,
                $sequence++
            );

            $exists = Patient::withTrashed()
                ->where('tenant_id', $tenantId)
                ->where('patient_number', $number)
                ->exists();
        } while ($exists);

        return $number;
    }

    /**
     * Return the active dentist profile for a professional membership.
     */
    private function professionalDentistId(
        TenantUser $membership
    ): ?int {
        $membership->loadMissing('role');

        if (! in_array(
            $membership->role?->slug,
            self::PROFESSIONAL_ROLES,
            true
        )) {
            return null;
        }

        $dentistId = Dentist::query()
            ->where('tenant_id', $membership->tenant_id)
            ->where('tenant_user_id', $membership->id)
            ->where('is_active', true)
            ->value('id');

        if (! $dentistId) {
            abort(
                403,
                'Non hai un profilo professionale attivo.'
            );
        }

        return (int) $dentistId;
    }

    /**
     * Restrict dentists and hygienists to their own patient relationships.
     */
    private function applyProfessionalScope(
        Builder $query,
        int $tenantId,
        ?int $ownDentistId
    ): void {
        if ($ownDentistId === null) {
            return;
        }

        $query->where(function (Builder $builder) use (
            $tenantId,
            $ownDentistId
        ): void {
            $builder->where(
                'reference_dentist_id',
                $ownDentistId
            )->orWhereHas(
                'appointments',
                function (Builder $appointments) use (
                    $tenantId,
                    $ownDentistId
                ): void {
                    $appointments
                        ->where('tenant_id', $tenantId)
                        ->where('dentist_id', $ownDentistId);
                }
            );
        });
    }

    /**
     * Verify access to an individual patient.
     */
    private function assertPatientAccess(
        TenantUser $membership,
        Patient $patient
    ): void {
        $ownDentistId = $this->professionalDentistId($membership);

        if ($ownDentistId === null) {
            return;
        }

        if ((int) $patient->reference_dentist_id === $ownDentistId) {
            return;
        }

        $hasOwnAppointment = $patient->appointments()
            ->where('tenant_id', $membership->tenant_id)
            ->where('dentist_id', $ownDentistId)
            ->exists();

        if (! $hasOwnAppointment) {
            abort(404, 'Paziente non trovato.');
        }
    }

    /**
     * Resolve and validate the patient reference dentist.
     */
    private function resolveReferenceDentist(
        TenantUser $membership,
        mixed $requestedDentistId
    ): ?int {
        $ownDentistId = $this->professionalDentistId($membership);

        if ($ownDentistId !== null) {
            if (
                $requestedDentistId !== null
                && (int) $requestedDentistId !== $ownDentistId
            ) {
                throw ValidationException::withMessages([
                    'reference_dentist_id' => [
                        'Puoi assegnare soltanto il tuo profilo professionale.',
                    ],
                ]);
            }

            return $ownDentistId;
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
                'reference_dentist_id' => [
                    'Il professionista selezionato non è attivo nello studio.',
                ],
            ]);
        }

        return (int) $requestedDentistId;
    }

    /**
     * Transform a patient into a directory row.
     */
    private function listItem(Patient $patient): array
    {
        return [
            'id' => $patient->id,
            'patient_number' => $patient->patient_number,
            'first_name' => $patient->first_name,
            'last_name' => $patient->last_name,
            'email' => $patient->email,
            'phone' => $patient->phone,
            'date_of_birth' => $patient->date_of_birth?->toDateString(),
            'reference_dentist' => $patient->referenceDentist
                ? [
                    'id' => $patient->referenceDentist->id,
                    'name' => $patient->referenceDentist
                        ->tenantUser?->user?->name,
                ]
                : null,
            'status' => $patient->trashed()
                ? 'archived'
                : ($patient->is_active ? 'active' : 'inactive'),
            'created_at' => $patient->created_at?->toIso8601String(),
        ];
    }

    /**
     * Transform a patient into an administrative profile.
     */
    private function detailItem(Patient $patient): array
    {
        return [
            'id' => $patient->id,
            'patient_number' => $patient->patient_number,
            'first_name' => $patient->first_name,
            'last_name' => $patient->last_name,
            'email' => $patient->email,
            'phone' => $patient->phone,
            'date_of_birth' => $patient->date_of_birth?->toDateString(),
            'gender' => $patient->gender,
            'address' => $patient->address,
            'city' => $patient->city,
            'postal_code' => $patient->postal_code,
            'emergency_contact_name' => $patient->emergency_contact_name,
            'emergency_contact_phone' => $patient->emergency_contact_phone,
            'administrative_notes' => $patient->administrative_notes,
            'reference_dentist' => $patient->referenceDentist
                ? [
                    'id' => $patient->referenceDentist->id,
                    'name' => $patient->referenceDentist
                        ->tenantUser?->user?->name,
                ]
                : null,
            'status' => $patient->trashed()
                ? 'archived'
                : ($patient->is_active ? 'active' : 'inactive'),
            'created_at' => $patient->created_at?->toIso8601String(),
            'updated_at' => $patient->updated_at?->toIso8601String(),
        ];
    }
}