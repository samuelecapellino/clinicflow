<?php

namespace App\Services;

use App\Models\Dentist;
use App\Models\Patient;
use App\Models\TenantUser;
use Illuminate\Database\Eloquent\Builder;

class ClinicalAccessService
{
    public function __construct(
        private readonly ActiveTenantResolver $tenantResolver
    ) {
    }

    public function assertPermission(
        TenantUser $membership,
        string $permission
    ): void {
        $membership->loadMissing('role.permissions');

        if (! $this->tenantResolver->hasPermission(
            $membership,
            $permission
        )) {
            abort(
                403,
                'Non disponi delle autorizzazioni cliniche necessarie.'
            );
        }
    }

    /**
     * Return the active professional profile for dentists and hygienists.
     */
    public function professionalDentistId(
        TenantUser $membership
    ): ?int {
        $membership->loadMissing('role');

        if (! in_array(
            $membership->role?->slug,
            ['dentist', 'hygienist'],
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
     * Return active patients visible in the clinical workspace.
     *
     * Owners can see all active patients in their tenant.
     * Dentists and hygienists are restricted to patients assigned to them
     * as reference dentist or linked through at least one appointment.
     */
    public function accessiblePatientsQuery(
        TenantUser $membership
    ): Builder {
        $membership->loadMissing('role');

        $tenantId = (int) $membership->tenant_id;

        $query = Patient::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true);

        if ($membership->role?->slug === 'owner') {
            return $query;
        }

        $dentistId = $this->professionalDentistId($membership);

        if ($dentistId === null) {
            abort(
                403,
                'Il tuo ruolo non dispone di accesso ai dati clinici.'
            );
        }

        return $query->where(function (Builder $builder) use (
            $tenantId,
            $dentistId
        ): void {
            $builder->where(
                'reference_dentist_id',
                $dentistId
            )->orWhereHas(
                'appointments',
                function (Builder $appointments) use (
                    $tenantId,
                    $dentistId
                ): void {
                    $appointments
                        ->where('tenant_id', $tenantId)
                        ->where('dentist_id', $dentistId);
                }
            );
        });
    }

    /**
     * Resolve a patient inside the active tenant and enforce clinical scope.
     */
    public function resolvePatient(
        TenantUser $membership,
        int $patientId
    ): Patient {
        return $this->accessiblePatientsQuery($membership)
            ->findOrFail($patientId);
    }
}
