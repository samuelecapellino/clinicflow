<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Dentist extends Model
{
    protected $fillable = [
        'tenant_id',
        'tenant_user_id',
        'professional_license_number',
        'specialization',
        'biography',
        'calendar_color',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function tenantUser(): BelongsTo
    {
        return $this->belongsTo(TenantUser::class);
    }

    public function appointments(): HasMany
    {
        return $this->hasMany(Appointment::class);
    }

    public function availabilities(): HasMany
    {
        return $this->hasMany(DentistAvailability::class);
    }

    public function timeOff(): HasMany
    {
        return $this->hasMany(DentistTimeOff::class);
    }

    public function patientTreatments(): HasMany
    {
        return $this->hasMany(PatientTreatment::class);
    }

    public function referencePatients(): HasMany
    {
        return $this->hasMany(
            Patient::class,
            'reference_dentist_id'
        );
    }

    public function treatmentPlans(): HasMany
{
    return $this->hasMany(TreatmentPlan::class);
}
}