<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Odontogram extends Model
{
    protected $fillable = [
        'tenant_id',
        'patient_id',
        'chart_data',
        'schema_version',
        'recorded_at',
        'notes',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'chart_data' => 'array',
            'schema_version' => 'integer',
            'recorded_at' => 'datetime',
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

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
