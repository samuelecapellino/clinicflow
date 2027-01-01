<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\Patient;
use App\Models\Quote;
use App\Models\Tenant;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InvoiceService
{
    /**
     * Maximum amount supported by DECIMAL(12, 2), expressed in cents.
     */
    private const MAX_TOTAL_CENTS = 999999999999;

    /**
     * Return a paginated invoice directory for one tenant.
     */
    public function paginate(
        int $tenantId,
        array $filters
    ): LengthAwarePaginator {
        $query = Invoice::query()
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
                'quote' => fn ($builder) => $builder
                    ->withTrashed()
                    ->select([
                        'id',
                        'tenant_id',
                        'quote_number',
                    ]),
            ])
            ->withCount('items');

        if (! empty($filters['search'])) {
            $search = trim($filters['search']);

            $query->where(function ($builder) use ($search): void {
                $builder
                    ->where('invoice_number', 'like', "%{$search}%")
                    ->orWhereHas('patient', function ($patientQuery) use (
                        $search
                    ): void {
                        $patientQuery
                            ->withTrashed()
                            ->where(function ($patientSearch) use (
                                $search
                            ): void {
                                $patientSearch
                                    ->where('patient_number', 'like', "%{$search}%")
                                    ->orWhere('first_name', 'like', "%{$search}%")
                                    ->orWhere('last_name', 'like', "%{$search}%");
                            });
                    })
                    ->orWhereHas('quote', function ($quoteQuery) use (
                        $search
                    ): void {
                        $quoteQuery
                            ->withTrashed()
                            ->where('quote_number', 'like', "%{$search}%");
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

        if (! empty($filters['from_date'])) {
            $query->whereDate(
                'issue_date',
                '>=',
                $filters['from_date']
            );
        }

        if (! empty($filters['to_date'])) {
            $query->whereDate(
                'issue_date',
                '<=',
                $filters['to_date']
            );
        }

        return $query
            ->orderByDesc('issue_date')
            ->orderByDesc('id')
            ->paginate((int) ($filters['per_page'] ?? 15))
            ->withQueryString()
            ->through(
                fn (Invoice $invoice): array => $this->presentSummary($invoice)
            );
    }

    /**
     * Return accepted quotes that do not already have an invoice.
     *
     * The endpoint exposes only the minimum information required
     * to create an invoice, without requiring patients.view.
     */
    public function options(
        int $tenantId,
        ?string $search = null
    ): array {
        $query = Quote::query()
            ->where('tenant_id', $tenantId)
            ->where('status', 'accepted')
            ->whereDoesntHave('invoices', function ($invoiceQuery): void {
                /*
                 * Include soft-deleted invoices too.
                 * An accepted quote must not generate a second invoice
                 * after an earlier invoice was deleted.
                 */
                $invoiceQuery->withTrashed();
            })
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
            ]);

        if ($search !== null && trim($search) !== '') {
            $term = trim($search);

            $query->where(function ($builder) use ($term): void {
                $builder
                    ->where('quote_number', 'like', "%{$term}%")
                    ->orWhereHas('patient', function ($patientQuery) use (
                        $term
                    ): void {
                        $patientQuery
                            ->withTrashed()
                            ->where(function ($patientSearch) use (
                                $term
                            ): void {
                                $patientSearch
                                    ->where('patient_number', 'like', "%{$term}%")
                                    ->orWhere('first_name', 'like', "%{$term}%")
                                    ->orWhere('last_name', 'like', "%{$term}%");
                            });
                    });
            });
        }

        $quotes = $query
            ->orderByDesc('issue_date')
            ->orderByDesc('id')
            ->limit(50)
            ->get([
                'id',
                'tenant_id',
                'patient_id',
                'quote_number',
                'issue_date',
                'valid_until',
                'subtotal',
                'discount_total',
                'tax_total',
                'total',
            ])
            ->map(fn (Quote $quote): array => [
                'id' => $quote->id,
                'quote_number' => $quote->quote_number,
                'issue_date' => $quote->issue_date?->toDateString(),
                'valid_until' => $quote->valid_until?->toDateString(),
                'subtotal' => $quote->subtotal,
                'discount_total' => $quote->discount_total,
                'tax_total' => $quote->tax_total,
                'total' => $quote->total,
                'patient' => $this->presentPatient($quote->patient),
            ])
            ->all();

        $currency = Tenant::query()
            ->where('id', $tenantId)
            ->value('currency');

        return [
            'quotes' => $quotes,
            'currency' => strtoupper(
                (string) ($currency ?: 'EUR')
            ),
        ];
    }

    /**
     * Find an invoice inside the active tenant.
     */
    public function find(
        int $tenantId,
        int $invoiceId
    ): array {
        $invoice = Invoice::query()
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
                'quote' => fn ($builder) => $builder
                    ->withTrashed()
                    ->select([
                        'id',
                        'tenant_id',
                        'quote_number',
                        'status',
                    ]),
                'creator:id,name',
                'items' => fn ($builder) => $builder
                    ->orderBy('position'),
                'items.treatment:id,tenant_id,code,name',
            ])
            ->findOrFail($invoiceId);

        return $this->presentDetail($invoice);
    }

    /**
     * Create an invoice from an accepted quote.
     *
     * All quote lines and totals are copied as immutable snapshots.
     */
    public function createFromQuote(
        int $tenantId,
        int $userId,
        int $quoteId,
        array $data
    ): array {
        return DB::transaction(function () use (
            $tenantId,
            $userId,
            $quoteId,
            $data
        ): array {
            /*
             * Serialize invoice number generation for this tenant.
             */
            DB::table('tenants')
                ->where('id', $tenantId)
                ->lockForUpdate()
                ->first();

            /*
             * Lock the quote to prevent simultaneous invoice creation.
             */
            $quote = Quote::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($quoteId);

            if ($quote->status !== 'accepted') {
                throw ValidationException::withMessages([
                    'quote_id' => [
                        'Puoi creare una fattura soltanto da un preventivo accettato.',
                    ],
                ]);
            }

            /*
             * Prevent duplicate invoices, including soft-deleted ones.
             */
            $invoiceAlreadyExists = Invoice::withTrashed()
                ->where('tenant_id', $tenantId)
                ->where('quote_id', $quote->id)
                ->exists();

            if ($invoiceAlreadyExists) {
                throw ValidationException::withMessages([
                    'quote_id' => [
                        'Questo preventivo dispone già di una fattura associata.',
                    ],
                ]);
            }

            $quoteItems = $quote->items()
                ->orderBy('position')
                ->get();

            if ($quoteItems->isEmpty()) {
                throw ValidationException::withMessages([
                    'quote_id' => [
                        'Il preventivo selezionato non contiene prestazioni.',
                    ],
                ]);
            }

            $issueDate = $data['issue_date']
                ?? now()->toDateString();

            $dueDate = $data['due_date'] ?? null;

            $this->assertValidDates(
                $issueDate,
                $dueDate
            );

            $currency = Tenant::query()
                ->where('id', $tenantId)
                ->value('currency');

            $invoice = Invoice::create([
                'tenant_id' => $tenantId,
                'patient_id' => $quote->patient_id,
                'quote_id' => $quote->id,
                'invoice_number' => $this->generateInvoiceNumber($tenantId),
                'status' => 'draft',
                'issue_date' => $issueDate,
                'due_date' => $dueDate,
                'currency' => strtoupper(
                    (string) ($currency ?: 'EUR')
                ),
                'subtotal' => $quote->subtotal,
                'discount_total' => $quote->discount_total,
                'tax_total' => $quote->tax_total,
                'total' => $quote->total,
                'amount_paid' => '0.00',
                'notes' => array_key_exists('notes', $data)
                    ? $data['notes']
                    : $quote->notes,
                'issued_at' => null,
                'voided_at' => null,
                'void_reason' => null,
                'created_by' => $userId,
            ]);

            /*
             * Copy every quote line. The invoice keeps the accepted
             * description, price, discount and tax snapshots even if
             * the catalog changes later.
             */
            foreach ($quoteItems as $quoteItem) {
                $invoice->items()->create([
                    'tenant_id' => $tenantId,
                    'treatment_id' => $quoteItem->treatment_id,
                    'description' => $quoteItem->description,
                    'quantity' => $quoteItem->quantity,
                    'unit_price' => $quoteItem->unit_price,
                    'discount_amount' => $quoteItem->discount_amount,
                    'tax_rate' => $quoteItem->tax_rate,
                    'line_total' => $quoteItem->line_total,
                    'position' => $quoteItem->position,
                ]);
            }

            return $this->find($tenantId, $invoice->id);
        });
    }

    /**
     * Update the header of a draft invoice.
     *
     * The patient, source quote, items and financial snapshots
     * cannot be replaced from this method.
     */
    public function updateDraft(
        int $tenantId,
        int $invoiceId,
        array $data
    ): array {
        return DB::transaction(function () use (
            $tenantId,
            $invoiceId,
            $data
        ): array {
            $invoice = Invoice::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($invoiceId);

            $this->assertDraft($invoice);

            $issueDate = array_key_exists('issue_date', $data)
                ? $data['issue_date']
                : $invoice->issue_date->toDateString();

            $dueDate = array_key_exists('due_date', $data)
                ? $data['due_date']
                : $invoice->due_date?->toDateString();

            $this->assertValidDates(
                $issueDate,
                $dueDate
            );

            $invoice->fill([
                'issue_date' => $issueDate,
                'due_date' => $dueDate,
                'notes' => array_key_exists('notes', $data)
                    ? $data['notes']
                    : $invoice->notes,
            ]);

            $invoice->save();

            return $this->find($tenantId, $invoice->id);
        });
    }

    /**
     * Issue a draft invoice.
     */
    public function issue(
        int $tenantId,
        int $invoiceId
    ): array {
        return DB::transaction(function () use (
            $tenantId,
            $invoiceId
        ): array {
            $invoice = Invoice::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($invoiceId);

            $this->assertDraft($invoice);

            if (! $invoice->items()->exists()) {
                throw ValidationException::withMessages([
                    'invoice' => [
                        'Non puoi emettere una fattura senza prestazioni.',
                    ],
                ]);
            }

            $totalCents = $this->toCents($invoice->total);

            if ($totalCents <= 0) {
                throw ValidationException::withMessages([
                    'invoice' => [
                        'Il totale della fattura deve essere maggiore di zero.',
                    ],
                ]);
            }

            $invoice->status = 'issued';
            $invoice->issued_at = now();
            $invoice->save();

            return $this->find($tenantId, $invoice->id);
        });
    }

    /**
     * Void a draft or unpaid invoice with a mandatory reason.
     *
     * Invoices with recorded payments cannot be voided here.
     * Payment reversals belong to the Payments module.
     */
    public function void(
        int $tenantId,
        int $invoiceId,
        string $reason
    ): array {
        return DB::transaction(function () use (
            $tenantId,
            $invoiceId,
            $reason
        ): array {
            $invoice = Invoice::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($invoiceId);

            if ($invoice->status === 'void') {
                return $this->find($tenantId, $invoice->id);
            }

            if (! in_array(
                $invoice->status,
                ['draft', 'issued', 'overdue'],
                true
            )) {
                throw ValidationException::withMessages([
                    'status' => [
                        'Non è possibile annullare una fattura in questo stato.',
                    ],
                ]);
            }

            $amountPaidCents = $this->toCents(
                $invoice->amount_paid
            );

            $hasPaymentHistory = $invoice->payments()
                ->whereIn('status', [
                    'pending',
                    'completed',
                    'refunded',
                    'partially_refunded',
                ])
                ->exists();

            if ($amountPaidCents > 0 || $hasPaymentHistory) {
                throw ValidationException::withMessages([
                    'invoice' => [
                        'Non puoi annullare una fattura con pagamenti registrati. Gestisci prima la situazione dal modulo Pagamenti.',
                    ],
                ]);
            }

            $normalizedReason = trim($reason);

            if (
                mb_strlen($normalizedReason) < 5
                || mb_strlen($normalizedReason) > 2000
            ) {
                throw ValidationException::withMessages([
                    'void_reason' => [
                        'La motivazione deve contenere da 5 a 2000 caratteri.',
                    ],
                ]);
            }

            $invoice->status = 'void';
            $invoice->voided_at = now();
            $invoice->void_reason = $normalizedReason;
            $invoice->save();

            return $this->find($tenantId, $invoice->id);
        });
    }

    /**
     * Generate a tenant-scoped sequential invoice number.
     *
     * The caller locks the tenant row before this method is called.
     */
    private function generateInvoiceNumber(int $tenantId): string
    {
        $prefix = 'FATT-' . now()->format('Y') . '-';

        $lastNumber = Invoice::withTrashed()
            ->where('tenant_id', $tenantId)
            ->where('invoice_number', 'like', $prefix . '%')
            ->orderByDesc('invoice_number')
            ->value('invoice_number');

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
     * Ensure due date is not before issue date.
     */
    private function assertValidDates(
        string $issueDate,
        ?string $dueDate
    ): void {
        try {
            $issue = CarbonImmutable::createFromFormat(
                '!Y-m-d',
                $issueDate
            );

            if (
                $issue === false
                || $issue->format('Y-m-d') !== $issueDate
            ) {
                throw new \RuntimeException();
            }

            if ($dueDate !== null) {
                $due = CarbonImmutable::createFromFormat(
                    '!Y-m-d',
                    $dueDate
                );

                if (
                    $due === false
                    || $due->format('Y-m-d') !== $dueDate
                    || $dueDate < $issueDate
                ) {
                    throw new \RuntimeException();
                }
            }
        } catch (\Throwable) {
            throw ValidationException::withMessages([
                'due_date' => [
                    'Le date della fattura non sono valide: la scadenza non può precedere la data di emissione.',
                ],
            ]);
        }
    }

    /**
     * Only draft invoices can be modified.
     */
    private function assertDraft(Invoice $invoice): void
    {
        if ($invoice->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => [
                    'Soltanto le fatture in bozza possono essere modificate o emesse.',
                ],
            ]);
        }
    }

    /**
     * Convert a non-negative decimal amount into integer cents.
     */
    private function toCents(mixed $value): int
    {
        $normalized = trim((string) $value);

        if (! preg_match('/^\d{1,10}(?:\.\d{1,2})?$/', $normalized)) {
            throw ValidationException::withMessages([
                'invoice' => [
                    'Uno degli importi della fattura non è valido.',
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

        if ($cents < 0 || $cents > self::MAX_TOTAL_CENTS) {
            throw ValidationException::withMessages([
                'invoice' => [
                    'L’importo della fattura supera il limite consentito.',
                ],
            ]);
        }

        return $cents;
    }

    /**
     * Convert integer cents into a database-friendly decimal string.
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
     * Present the invoice summary.
     */
    private function presentSummary(Invoice $invoice): array
    {
        $totalCents = $this->toCents($invoice->total);
        $paidCents = $this->toCents($invoice->amount_paid);

        return [
            'id' => $invoice->id,
            'invoice_number' => $invoice->invoice_number,
            'status' => $invoice->status,
            'issue_date' => $invoice->issue_date?->toDateString(),
            'due_date' => $invoice->due_date?->toDateString(),
            'currency' => $invoice->currency,
            'subtotal' => $invoice->subtotal,
            'discount_total' => $invoice->discount_total,
            'tax_total' => $invoice->tax_total,
            'total' => $invoice->total,
            'amount_paid' => $invoice->amount_paid,
            'amount_due' => $this->fromCents(
                max(0, $totalCents - $paidCents)
            ),
            'items_count' => $invoice->items_count,
            'patient' => $this->presentPatient($invoice->patient),
            'quote' => $invoice->quote
                ? [
                    'id' => $invoice->quote->id,
                    'quote_number' => $invoice->quote->quote_number,
                ]
                : null,
            'issued_at' => $invoice->issued_at?->toIso8601String(),
            'created_at' => $invoice->created_at?->toIso8601String(),
        ];
    }

    /**
     * Present the complete invoice detail.
     */
    private function presentDetail(Invoice $invoice): array
    {
        return [
            ...$this->presentSummary($invoice),

            'notes' => $invoice->notes,
            'created_by' => $invoice->created_by,
            'creator_name' => $invoice->creator?->name,
            'voided_at' => $invoice->voided_at?->toIso8601String(),
            'void_reason' => $invoice->void_reason,

            'items' => $invoice->items->map(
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
     * Present only the minimum patient information required.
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