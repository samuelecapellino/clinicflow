<?php

namespace App\Services;

use App\Models\Dentist;
use App\Models\Patient;
use App\Models\PatientTreatment;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\Treatment;
use App\Models\TreatmentPlan;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TreatmentPlanService
{
private const TRANSITIONS = [
'draft' => [
'proposed',
'cancelled',
],
'proposed' => [
'approved',
'cancelled',
],
'approved' => [
'in_progress',
'on_hold',
'cancelled',
],
'in_progress' => [
'completed',
'on_hold',
],
'on_hold' => [
'approved',
'in_progress',
'cancelled',
],
'completed' => [],
'cancelled' => [],
];

public function __construct(
private readonly ClinicalAccessService $access
) {
}

public function paginate(
Patient $patient,
int $perPage
): LengthAwarePaginator {
return TreatmentPlan::query()
->where('tenant_id', $patient->tenant_id)
->where('patient_id', $patient->id)
->with([
'dentist.tenantUser.user:id,name',
'creator:id,name',
'items.treatment:id,code,name',
'items.dentist.tenantUser.user:id,name',
])
->orderByDesc('created_at')
->paginate($perPage)
->through(
fn (TreatmentPlan $plan): array =>
$this->present($plan)
);
}

public function find(
Patient $patient,
int $planId
): TreatmentPlan {
return TreatmentPlan::query()
->where('tenant_id', $patient->tenant_id)
->where('patient_id', $patient->id)
->with([
'dentist.tenantUser.user:id,name',
'creator:id,name',
'items.treatment:id,code,name',
'items.dentist.tenantUser.user:id,name',
])
->findOrFail($planId);
}

public function create(
Patient $patient,
TenantUser $membership,
User $user,
array $data
): TreatmentPlan {
return DB::transaction(function () use (
$patient,
$membership,
$user,
$data
): TreatmentPlan {
// Serializza la numerazione dei piani dello stesso studio.
Tenant::query()
->whereKey($membership->tenant_id)
->lockForUpdate()
->firstOrFail();

$dentistId = $this->resolveDentist(
$membership,
$data['dentist_id'] ?? null
);

$plan = TreatmentPlan::create([
'tenant_id' => $membership->tenant_id,
'patient_id' => $patient->id,
'dentist_id' => $dentistId,
'plan_number' => $this->generatePlanNumber(
$membership->tenant_id
),
'title' => $data['title'],
'status' => 'draft',
'notes' => $data['notes'] ?? null,
'created_by' => $user->id,
]);

foreach ($data['items'] as $position => $itemData) {
$catalogTreatment = Treatment::query()
->where('tenant_id', $membership->tenant_id)
->where('is_active', true)
->findOrFail($itemData['treatment_id']);

$itemDentistId = array_key_exists(
'dentist_id',
$itemData
)
? $this->resolveDentist(
$membership,
$itemData['dentist_id']
)
: $dentistId;

$quantity = (int) $itemData['quantity'];

$duration = (int) $catalogTreatment->duration_minutes
* $quantity;

if ($duration > 65535) {
throw ValidationException::withMessages([
"items.{$position}.quantity" => [
'La durata complessiva della prestazione supera il limite consentito.',
],
]);
}

$unitPriceCents = (int) round(
(float) $catalogTreatment->price * 100
);

$totalPrice = number_format(
($unitPriceCents * $quantity) / 100,
2,
'.',
''
);

PatientTreatment::create([
'tenant_id' => $membership->tenant_id,
'patient_id' => $patient->id,
'treatment_plan_id' => $plan->id,
'position' => $position + 1,
'treatment_id' => $catalogTreatment->id,
'dentist_id' => $itemDentistId,
'name' => $catalogTreatment->name,
'description' => $itemData['description']
?? $catalogTreatment->description,
'quantity' => $quantity,
'duration_minutes' => $duration,
'unit_price' => $catalogTreatment->price,
'total_price' => $totalPrice,
'status' => 'planned',
'planned_date' => $itemData['planned_date'] ?? null,
'clinical_notes' => $itemData['clinical_notes'] ?? null,
'created_by' => $user->id,
]);
}

return $this->find($patient, $plan->id);
});
}

public function update(
Patient $patient,
int $planId,
array $data
): TreatmentPlan {
return DB::transaction(function () use (
$patient,
$planId,
$data
): TreatmentPlan {
$plan = TreatmentPlan::query()
->where('tenant_id', $patient->tenant_id)
->where('patient_id', $patient->id)
->lockForUpdate()
->findOrFail($planId);

if (array_key_exists('title', $data)) {
$plan->title = $data['title'];
}

if (array_key_exists('notes', $data)) {
$plan->notes = $data['notes'];
}

if (isset($data['status'])) {
$currentStatus = $plan->status;
$nextStatus = $data['status'];

if (
$currentStatus !== $nextStatus
&& ! in_array(
$nextStatus,
self::TRANSITIONS[$currentStatus] ?? [],
true
)
) {
throw ValidationException::withMessages([
'status' => [
"Transizione non consentita da {$currentStatus} a {$nextStatus}.",
],
]);
}

if (
$nextStatus === 'completed'
&& $plan->items()
->where('status', '!=', 'completed')
->exists()
) {
throw ValidationException::withMessages([
'status' => [
'Non puoi completare il piano finché tutte le prestazioni non risultano completate.',
],
]);
}

if ($nextStatus === 'completed' && ! $plan->items()->exists()) {
throw ValidationException::withMessages([
'status' => [
'Non puoi completare un piano senza prestazioni.',
],
]);
}

$now = now();

if ($nextStatus === 'proposed' && $plan->proposed_at === null) {
$plan->proposed_at = $now;
}

if ($nextStatus === 'approved' && $plan->approved_at === null) {
$plan->approved_at = $now;
}

if (
$nextStatus === 'in_progress'
&& $plan->started_at === null
) {
$plan->started_at = $now;
}

if ($nextStatus === 'completed') {
$plan->completed_at = $now;
}

$plan->status = $nextStatus;
}

$plan->save();

return $this->find($patient, $plan->id);
});
}

private function generatePlanNumber(int $tenantId): string
{
$sequence = TreatmentPlan::withTrashed()
->where('tenant_id', $tenantId)
->count() + 1;

do {
$planNumber = 'PT-' . str_pad(
(string) $sequence,
6,
'0',
STR_PAD_LEFT
);

$exists = TreatmentPlan::withTrashed()
->where('tenant_id', $tenantId)
->where('plan_number', $planNumber)
->exists();

$sequence++;
} while ($exists);

return $planNumber;
}

private function resolveDentist(
TenantUser $membership,
mixed $requestedDentistId
): ?int {
$professionalDentistId = $this->access
->professionalDentistId($membership);

if ($professionalDentistId !== null) {
if (
$requestedDentistId !== null
&& (int) $requestedDentistId !== $professionalDentistId
) {
throw ValidationException::withMessages([
'dentist_id' => [
'Puoi assegnare soltanto il tuo profilo professionale.',
],
]);
}

return $professionalDentistId;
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
'dentist_id' => [
'Il professionista selezionato non è attivo nello studio.',
],
]);
}

return (int) $requestedDentistId;
}

public function presentDetail(TreatmentPlan $plan): array
{
$plan->loadMissing([
'dentist.tenantUser.user:id,name',
'creator:id,name',
'items.treatment:id,code,name',
'items.dentist.tenantUser.user:id,name',
]);

return $this->present($plan);
}

private function present(TreatmentPlan $plan): array
{
return [
'id' => $plan->id,
'patient_id' => $plan->patient_id,
'dentist_id' => $plan->dentist_id,
'dentist_name' => $plan->dentist?->tenantUser?->user?->name,
'plan_number' => $plan->plan_number,
'title' => $plan->title,
'status' => $plan->status,
'notes' => $plan->notes,
'proposed_at' => $plan->proposed_at?->toIso8601String(),
'approved_at' => $plan->approved_at?->toIso8601String(),
'started_at' => $plan->started_at?->toIso8601String(),
'completed_at' => $plan->completed_at?->toIso8601String(),
'created_by' => $plan->created_by,
'creator_name' => $plan->creator?->name,
'items' => $plan->items->map(
fn (PatientTreatment $item): array => [
'id' => $item->id,
'position' => $item->position,
'treatment_id' => $item->treatment_id,
'catalog_code' => $item->treatment?->code,
'name' => $item->name,
'description' => $item->description,
'dentist_id' => $item->dentist_id,
'dentist_name' => $item->dentist?->tenantUser?->user?->name,
'quantity' => $item->quantity,
'duration_minutes' => $item->duration_minutes,
'unit_price' => $item->unit_price,
'total_price' => $item->total_price,
'status' => $item->status,
'planned_date' => $item->planned_date?->toDateString(),
'clinical_notes' => $item->clinical_notes,
]
)->values(),
'created_at' => $plan->created_at?->toIso8601String(),
'updated_at' => $plan->updated_at?->toIso8601String(),
];
}
}
