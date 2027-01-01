<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\TenantUser;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

class ClinicalAuditService
{
    /**
     * Log a clinical event without copying sensitive clinical contents.
     */
    public function log(
        Request $request,
        TenantUser $membership,
        User $user,
        string $event,
        Model $auditable,
        array $metadata = []
    ): void {
        $allowedMetadata = [
            'patient_id',
            'record_id',
            'record_type',
            'odontogram_id',
            'treatment_id',
            'treatment_plan_id',
            'document_id',
            'document_type',
            'file_size',
            'changed_fields',
            'result_count',
        ];

        $safeMetadata = array_intersect_key(
            $metadata,
            array_flip($allowedMetadata)
        );

        AuditLog::create([
            'tenant_id' => $membership->tenant_id,
            'user_id' => $user->id,
            'event' => $event,
            'auditable_type' => $auditable->getMorphClass(),
            'auditable_id' => $auditable->getKey() !== null
                ? (string) $auditable->getKey()
                : null,
            'old_values' => null,
            'new_values' => null,
            'metadata' => $safeMetadata,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'created_at' => now(),
        ]);
    }
}