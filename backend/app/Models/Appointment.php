<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Appointment extends Model
{
    protected $fillable = [
        'tenant_id',
        'patient_id',
        'dentist_id',
        'room_id',
        'start_at',
        'end_at',
        'status',
        'title',
        'notes',
        'cancellation_reason',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'start_at' => 'datetime',
            'end_at' => 'datetime',
        ];
    }

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class);
    }

    public function dentist(): BelongsTo
    {
        return $this->belongsTo(Dentist::class);
    }

    public function room(): BelongsTo
    {
        return $this->belongsTo(Room::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function appointmentTreatments(): HasMany
    {
        return $this->hasMany(AppointmentTreatment::class);
    }

    public function treatments(): BelongsToMany
    {
        return $this->belongsToMany(
            Treatment::class,
            'appointment_treatments',
            'appointment_id',
            'treatment_id'
        )
            ->using(AppointmentTreatment::class)
            ->withPivot([
                'tenant_id',
                'price',
                'duration_minutes',
                'quantity',
                'notes',
                'created_at',
            ]);
    }

    public function equipments(): BelongsToMany
    {
        return $this->belongsToMany(
            Equipment::class,
            'appointment_equipment',
            'appointment_id',
            'equipment_id'
        )
            ->withPivot('tenant_id')
            ->withTimestamps();
    }
}
