<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\Pivot;

class AppointmentTreatment extends Pivot
{
    protected $table = 'appointment_treatments';

    public $incrementing = true;

    public $timestamps = false;

    protected $fillable = [
        'tenant_id',
        'appointment_id',
        'treatment_id',
        'price',
        'duration_minutes',
        'quantity',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'decimal:2',
            'duration_minutes' => 'integer',
            'quantity' => 'integer',
            'created_at' => 'datetime',
        ];
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class);
    }

    public function treatment(): BelongsTo
    {
        return $this->belongsTo(Treatment::class);
    }
}
