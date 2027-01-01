<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class PatientTreatment extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'tenant_id',
        'patient_id',
        'treatment_plan_id',
        'position',
        'treatment_id',
        'dentist_id',
        'name',
        'description',
        'quantity',
        'duration_minutes',
        'unit_price',
        'total_price',
        'status',
        'planned_date',
        'started_at',
        'completed_at',
        'clinical_notes',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'quantity' => 'integer',
            'duration_minutes' => 'integer',
            'unit_price' => 'decimal:2',
            'total_price' => 'decimal:2',
            'planned_date' => 'date',
            'started_at' => 'datetime',
            'completed_at' => 'datetime',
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

    public function plan(): BelongsTo
    {
        return $this->belongsTo(
            TreatmentPlan::class,
            'treatment_plan_id'
        );
    }

    public function treatment(): BelongsTo
    {
        return $this->belongsTo(Treatment::class);
    }

    public function dentist(): BelongsTo
    {
        return $this->belongsTo(Dentist::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}