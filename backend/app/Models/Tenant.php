<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Tenant extends Model
{
    protected $fillable = [
        'name',
        'slug',
        'status',
        'timezone',
        'currency',
    ];

    public function tenantUsers(): HasMany
    {
        return $this->hasMany(TenantUser::class);
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(
            User::class,
            'tenant_users',
            'tenant_id',
            'user_id'
        )
            ->using(TenantUser::class)
            ->withPivot([
                'role_id',
                'first_name',
                'last_name',
                'phone',
                'status',
                'joined_at',
            ])
            ->withTimestamps();
    }

    public function staffInvitations(): HasMany
    {
        return $this->hasMany(StaffInvitation::class);
    }

    public function consents(): HasMany
    {
        return $this->hasMany(Consent::class);
    }

    public function patients(): HasMany
    {
        return $this->hasMany(Patient::class);
    }

    public function appointments(): HasMany
    {
        return $this->hasMany(Appointment::class);
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    public function businessHours(): HasMany
    {
        return $this->hasMany(StudioBusinessHour::class);
    }

    public function closures(): HasMany
    {
        return $this->hasMany(StudioClosure::class);
    }

    public function roomBlocks(): HasMany
    {
        return $this->hasMany(RoomBlock::class);
    }

    public function treatmentCategories(): HasMany
    {
        return $this->hasMany(TreatmentCategory::class);
    }

    public function treatmentPlans(): HasMany
    {
        return $this->hasMany(TreatmentPlan::class);
    }
}