<?php

namespace App\Services;

use App\Models\Patient;
use App\Models\Quote;
use App\Models\Treatment;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class QuoteService
{
    /**
     * Maximum amount supported by DECIMAL(12, 2), expressed in cents.
     */
    private const MAX_TOTAL_CENTS = 999999999999;

    private const STATUSES = [
        'draft',
        'sent',
        'accepted',
        'rejected',
        'expired',
        'cancelled',
    ];

    /**
     * Return a paginated quote directory for one tenant.
     */
    public function paginate(
        int $tenantId,
        array $filters
    ): LengthAwarePaginator {
        $query = Quote::query()
            ->where('tenant_id', $tenantId)
            ->with([
                'patient' => fn ($builder) => $builder
                    ->withTrashed()
                    ->select([
                        'id',
                        'tenant_id',
                        'patient_number',
                        'first_name',
                        'last_name',
                    ]),
            ])
            ->withCount('items');

        if (! empty($filters['search'])) {
            $search = trim($filters['search']);

            $query->where(function ($builder) use ($search): void {
                $builder
                    ->where('quote_number', 'like', "%{$search}%")
                    ->orWhereHas('patient', function ($patientQuery) use (
                        $search
                    ): void {
                        $patientQuery
                            ->withTrashed()
                            ->where('patient_number', 'like', "%{$search}%")
                            ->orWhere('first_name', 'like', "%{$search}%")
                            ->orWhere('last_name', 'like', "%{$search}%");
                    });
            });
        }

        $status = $filters['status'] ?? 'all';

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        if (! empty($filters['patient_id'])) {
            $query->where(
                'patient_id',
                (int) $filters['patient_id']
            );
        }

        return $query
            ->orderByDesc('issue_date')
            ->orderByDesc('id')
            ->paginate((int) ($filters['per_page'] ?? 15))
            ->withQueryString()
            ->through(
                fn (Quote $quote): array => $this->presentSummary($quote)
            );
    }

    /**
     * Return the minimum patient and treatment information needed
     * to create or edit a quote.
     */
    public function options(
        int $tenantId,
        ?string $search = null
    ): array {
        $patientsQuery = Patient::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true);

        if ($search !== null && trim($search) !== '') {
            $term = trim($search);

            $patientsQuery->where(function ($builder) use ($term): void {
                $builder
                    ->where('patient_number', 'like', "%{$term}%")
                    ->orWhere('first_name', 'like', "%{$term}%")
                    ->orWhere('last_name', 'like', "%{$term}%");
            });
        }

        $patients = $patientsQuery
            ->orderBy('last_name')
            ->orderBy('first_name')
            ->limit(50)
            ->get([
                'id',
                'patient_number',
                'first_name',
                'last_name',
            ])
            ->map(fn (Patient $patient): array => [
                'id' => $patient->id,
                'patient_number' => $patient->patient_number,
                'first_name' => $patient->first_name,
                'last_name' => $patient->last_name,
            ])
            ->all();

        $treatments = Treatment::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->orderBy('name')
            ->get([
                'id',
                'code',
                'name',
                'description',
                'duration_minutes',
                'price',
            ])
            ->map(fn (Treatment $treatment): array => [
                'id' => $treatment->id,
                'code' => $treatment->code,
                'name' => $treatment->name,
                'description' => $treatment->description,
                'duration_minutes' => $treatment->duration_minutes,
                'price' => $treatment->price,
            ])
            ->all();

        return [
            'patients' => $patients,
            'treatments' => $treatments,
        ];
    }

    /**
     * Find a quote inside the active tenant.
     */
    public function find(
        int $tenantId,
        int $quoteId
    ): array {
        $quote = Quote::query()
            ->where('tenant_id', $tenantId)
            ->withCount('items')
            ->with([
                'patient' => fn ($builder) => $builder
                    ->withTrashed()
                    ->select([
                        'id',
                        'tenant_id',
                        'patient_number',
                        'first_name',
                        'last_name',
                    ]),
                'creator:id,name',
                'items' => fn ($builder) => $builder
                    ->orderBy('position'),
                'items.treatment:id,tenant_id,code,name',
            ])
            ->findOrFail($quoteId);

        return $this->presentDetail($quote);
    }

    /**
     * Create a quote and its items in one transaction.
     */
    public function create(
        int $tenantId,
        int $userId,
        array $data
    ): array {
        return DB::transaction(function () use (
            $tenantId,
            $userId,
            $data
        ): array {
            /*
             * Lock the tenant row to serialize quote number generation.
             */
            DB::table('tenants')
                ->where('id', $tenantId)
                ->lockForUpdate()
                ->first();

            $this->resolveActivePatient(
                $tenantId,
                (int) $data['patient_id']
            );

            $calculation = $this->calculateItems(
                $tenantId,
                $data['items']
            );

            $quote = Quote::create([
                'tenant_id' => $tenantId,
                'patient_id' => (int) $data['patient_id'],
                'quote_number' => $this->generateQuoteNumber($tenantId),
                'status' => 'draft',
                'issue_date' => $data['issue_date'],
                'valid_until' => $data['valid_until'] ?? null,
                ...$calculation['totals'],
                'notes' => $data['notes'] ?? null,
                'created_by' => $userId,
            ]);

            $this->persistItems(
                $quote,
                $tenantId,
                $calculation['items']
            );

            return $this->find($tenantId, $quote->id);
        });
    }

    /**
     * Update a draft quote and replace its items transactionally.
     */
    public function update(
        int $tenantId,
        int $quoteId,
        array $data
    ): array {
        return DB::transaction(function () use (
            $tenantId,
            $quoteId,
            $data
        ): array {
            $quote = Quote::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($quoteId);

            $this->assertDraft($quote);

            $this->resolveActivePatient(
                $tenantId,
                (int) $data['patient_id']
            );

            $calculation = $this->calculateItems(
                $tenantId,
                $data['items']
            );

            $quote->fill([
                'patient_id' => (int) $data['patient_id'],
                'issue_date' => $data['issue_date'],
                'valid_until' => $data['valid_until'] ?? null,
                ...$calculation['totals'],
                'notes' => $data['notes'] ?? null,
            ]);

            $quote->save();

            /*
             * Quote items are replaced only while the quote is a draft.
             * Each replacement is part of the same transaction.
             */
            $quote->items()->delete();

            $this->persistItems(
                $quote,
                $tenantId,
                $calculation['items']
            );

            return $this->find($tenantId, $quote->id);
        });
    }

    /**
     * Move a quote through its allowed lifecycle.
     */
    public function updateStatus(
        int $tenantId,
        int $quoteId,
        string $newStatus
    ): array {
        return DB::transaction(function () use (
            $tenantId,
            $quoteId,
            $newStatus
        ): array {
            $quote = Quote::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($quoteId);

            if (! in_array($newStatus, self::STATUSES, true)) {
                throw ValidationException::withMessages([
                    'status' => [
                        'Lo stato selezionato non è valido.',
                    ],
                ]);
            }

            if ($quote->status === $newStatus) {
                return $this->find($tenantId, $quote->id);
            }

            $transitions = [
                'draft' => ['sent', 'cancelled'],
                'sent' => [
                    'accepted',
                    'rejected',
                    'expired',
                    'cancelled',
                ],
                'accepted' => [],
                'rejected' => [],
                'expired' => [],
                'cancelled' => [],
            ];

            if (! in_array(
                $newStatus,
                $transitions[$quote->status] ?? [],
                true
            )) {
                throw ValidationException::withMessages([
                    'status' => [
                        'La transizione richiesta non è consentita.',
                    ],
                ]);
            }

            $validUntil = $quote->valid_until?->toDateString();
            $today = now()->toDateString();

            if (
                $newStatus === 'sent'
                && $validUntil !== null
                && $validUntil < $today
            ) {
                throw ValidationException::withMessages([
                    'status' => [
                        'Non puoi inviare un preventivo la cui validità è già scaduta.',
                    ],
                ]);
            }

            if (
                $newStatus === 'expired'
                && ($validUntil === null || $validUntil >= $today)
            ) {
                throw ValidationException::withMessages([
                    'status' => [
                        'Un preventivo può essere segnato come scaduto soltanto dopo la data di validità.',
                    ],
                ]);
            }

            $quote->status = $newStatus;
            $quote->save();

            return $this->find($tenantId, $quote->id);
        });
    }

    /**
     * Resolve an active patient belonging to the current tenant.
     */
    private function resolveActivePatient(
        int $tenantId,
        int $patientId
    ): Patient {
        return Patient::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->findOrFail($patientId);
    }

    /**
     * Calculate item snapshots and totals using integer cents.
     *
     * discount_amount represents the discount for the entire line,
     * not the discount per unit.
     */
    private function calculateItems(
        int $tenantId,
        array $items
    ): array {
        $preparedItems = [];

        $subtotalCents = 0;
        $discountCentsTotal = 0;
        $taxCentsTotal = 0;
        $totalCents = 0;

        foreach ($items as $index => $item) {
            $treatmentId = ! empty($item['treatment_id'])
                ? (int) $item['treatment_id']
                : null;

            if ($treatmentId !== null) {
                $treatment = Treatment::query()
                    ->where('tenant_id', $tenantId)
                    ->where('is_active', true)
                    ->findOrFail($treatmentId);

                /*
                 * Catalog-linked items always use the current server-side
                 * name and price, never values supplied by the browser.
                 */
                $description = $treatment->name;
                $unitPriceCents = $this->toCents($treatment->price);
            } else {
                $description = trim(
                    (string) ($item['description'] ?? '')
                );

                if ($description === '') {
                    throw ValidationException::withMessages([
                        "items.{$index}.description" => [
                            'La descrizione della prestazione è obbligatoria.',
                        ],
                    ]);
                }

                $unitPriceCents = $this->toCents(
                    $item['unit_price'] ?? null
                );
            }

            $quantity = (int) $item['quantity'];

            if ($quantity < 1 || $quantity > 65535) {
                throw ValidationException::withMessages([
                    "items.{$index}.quantity" => [
                        'La quantità deve essere compresa tra 1 e 65535.',
                    ],
                ]);
            }

            $grossCents = $unitPriceCents * $quantity;

            $discountCents = $this->toCents(
                $item['discount_amount'] ?? '0.00'
            );

            $taxRateBasisPoints = $this->toRateBasisPoints(
                $item['tax_rate'] ?? '0.00'
            );

            if ($discountCents > $grossCents) {
                throw ValidationException::withMessages([
                    "items.{$index}.discount_amount" => [
                        'Lo sconto non può superare il valore della prestazione.',
                    ],
                ]);
            }

            $taxableCents = $grossCents - $discountCents;

            /*
             * tax_rate is expressed as a percentage with two decimals.
             * For example, 21.00 is represented by 2100 basis points.
             */
            $lineTaxCents = intdiv(
                ($taxableCents * $taxRateBasisPoints) + 5000,
                10000
            );

            $lineTotalCents = $taxableCents + $lineTaxCents;

            $subtotalCents += $grossCents;
            $discountCentsTotal += $discountCents;
            $taxCentsTotal += $lineTaxCents;
            $totalCents += $lineTotalCents;

            $this->assertMaximumAmount($grossCents);
            $this->assertMaximumAmount($subtotalCents);
            $this->assertMaximumAmount($discountCentsTotal);
            $this->assertMaximumAmount($taxCentsTotal);
            $this->assertMaximumAmount($totalCents);

            $preparedItems[] = [
                'treatment_id' => $treatmentId,
                'description' => $description,
                'quantity' => $quantity,
                'unit_price' => $this->fromCents($unitPriceCents),
                'discount_amount' => $this->fromCents($discountCents),
                'tax_rate' => $this->formatRate($taxRateBasisPoints),
                'line_total' => $this->fromCents($lineTotalCents),
                'position' => $index + 1,
            ];
        }

        if ($preparedItems === []) {
            throw ValidationException::withMessages([
                'items' => [
                    'Il preventivo deve contenere almeno una prestazione.',
                ],
            ]);
        }

        return [
            'items' => $preparedItems,
            'totals' => [
                'subtotal' => $this->fromCents($subtotalCents),
                'discount_total' => $this->fromCents($discountCentsTotal),
                'tax_total' => $this->fromCents($taxCentsTotal),
                'total' => $this->fromCents($totalCents),
            ],
        ];
    }

    /**
     * Persist quote items with the tenant identifier.
     */
    private function persistItems(
        Quote $quote,
        int $tenantId,
        array $items
    ): void {
        foreach ($items as $item) {
            $quote->items()->create([
                'tenant_id' => $tenantId,
                ...$item,
            ]);
        }
    }

    /**
     * Generate a tenant-scoped, sequential quote number.
     *
     * The caller locks the tenant row before this method is called.
     */
    private function generateQuoteNumber(int $tenantId): string
    {
        $prefix = 'PREV-' . now()->format('Y') . '-';

        $lastNumber = Quote::withTrashed()
            ->where('tenant_id', $tenantId)
            ->where('quote_number', 'like', $prefix . '%')
            ->orderByDesc('quote_number')
            ->value('quote_number');

        $lastSequence = $lastNumber !== null
            ? (int) substr($lastNumber, strlen($prefix))
            : 0;

        return $prefix . str_pad(
            (string) ($lastSequence + 1),
            6,
            '0',
            STR_PAD_LEFT
        );
    }

    /**
     * Convert a non-negative decimal amount into integer cents.
     *
     * Only up to two fractional digits are accepted. This avoids
     * floating-point arithmetic and silent monetary rounding.
     */
    private function toCents(mixed $value): int
    {
        $normalized = trim((string) $value);

        if (! preg_match('/^\d{1,10}(?:\.\d{1,2})?$/', $normalized)) {
            throw ValidationException::withMessages([
                'items' => [
                    'Uno degli importi non è valido. Usa un numero positivo con massimo due decimali.',
                ],
            ]);
        }

        [$whole, $fraction] = array_pad(
            explode('.', $normalized, 2),
            2,
            '0'
        );

        $fraction = str_pad($fraction, 2, '0');

        $cents = ((int) $whole * 100) + (int) $fraction;

        $this->assertMaximumAmount($cents);

        return $cents;
    }

    /**
     * Convert a percentage rate into basis points.
     *
     * For example:
     * 21.00 -> 2100
     * 10.50 -> 1050
     */
    private function toRateBasisPoints(mixed $value): int
    {
        $normalized = trim((string) $value);

        if (! preg_match('/^\d{1,3}(?:\.\d{1,2})?$/', $normalized)) {
            throw ValidationException::withMessages([
                'items' => [
                    'L’aliquota deve essere un numero compreso tra 0 e 100, con massimo due decimali.',
                ],
            ]);
        }

        [$whole, $fraction] = array_pad(
            explode('.', $normalized, 2),
            2,
            '0'
        );

        $fraction = str_pad($fraction, 2, '0');

        $basisPoints = ((int) $whole * 100) + (int) $fraction;

        if ($basisPoints > 10000) {
            throw ValidationException::withMessages([
                'items' => [
                    'L’aliquota non può superare il 100%.',
                ],
            ]);
        }

        return $basisPoints;
    }

    /**
     * Format percentage basis points as a decimal string.
     */
    private function formatRate(int $basisPoints): string
    {
        return sprintf(
            '%d.%02d',
            intdiv($basisPoints, 100),
            $basisPoints % 100
        );
    }

    /**
     * Convert cents into a database-friendly decimal string.
     */
    private function fromCents(int $cents): string
    {
        return sprintf(
            '%d.%02d',
            intdiv($cents, 100),
            $cents % 100
        );
    }

    /**
     * Ensure decimal values fit the database DECIMAL(12, 2) columns.
     */
    private function assertMaximumAmount(int $cents): void
    {
        if ($cents < 0 || $cents > self::MAX_TOTAL_CENTS) {
            throw ValidationException::withMessages([
                'items' => [
                    'Il totale del preventivo supera l’importo massimo consentito.',
                ],
            ]);
        }
    }

    /**
     * Only draft quotes can be edited.
     */
    private function assertDraft(Quote $quote): void
    {
        if ($quote->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => [
                    'Soltanto i preventivi in bozza possono essere modificati.',
                ],
            ]);
        }
    }

    /**
     * Present the quote summary without sensitive patient information.
     */
    private function presentSummary(Quote $quote): array
    {
        return [
            'id' => $quote->id,
            'quote_number' => $quote->quote_number,
            'status' => $quote->status,
            'issue_date' => $quote->issue_date?->toDateString(),
            'valid_until' => $quote->valid_until?->toDateString(),
            'subtotal' => $quote->subtotal,
            'discount_total' => $quote->discount_total,
            'tax_total' => $quote->tax_total,
            'total' => $quote->total,
            'items_count' => $quote->items_count,
            'patient' => $this->presentPatient($quote->patient),
            'created_at' => $quote->created_at?->toIso8601String(),
        ];
    }

    /**
     * Present the complete quote detail.
     */
    private function presentDetail(Quote $quote): array
    {
        return [
            ...$this->presentSummary($quote),
            'notes' => $quote->notes,
            'created_by' => $quote->created_by,
            'creator_name' => $quote->creator?->name,

            'items' => $quote->items->map(
                fn ($item): array => [
                    'id' => $item->id,
                    'treatment_id' => $item->treatment_id,
                    'treatment_code' => $item->treatment?->code,
                    'description' => $item->description,
                    'quantity' => $item->quantity,
                    'unit_price' => $item->unit_price,
                    'discount_amount' => $item->discount_amount,
                    'tax_rate' => $item->tax_rate,
                    'line_total' => $item->line_total,
                    'position' => $item->position,
                ]
            )->values()->all(),
        ];
    }

    /**
     * Present only the minimum patient information needed for a quote.
     */
    private function presentPatient(?Patient $patient): ?array
    {
        if ($patient === null) {
            return null;
        }

        return [
            'id' => $patient->id,
            'patient_number' => $patient->patient_number,
            'first_name' => $patient->first_name,
            'last_name' => $patient->last_name,
        ];
    }
}
