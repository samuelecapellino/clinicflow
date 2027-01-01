<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\Payment;
use App\Models\PaymentRefund;
use App\Models\Patient;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PaymentService
{
    /**
     * Maximum DECIMAL(12,2) amount, expressed in cents.
     */
    private const MAX_AMOUNT_CENTS = 999999999999;

    /**
     * Return a paginated payment directory.
     */
    public function paginate(
        int $tenantId,
        array $filters
    ): LengthAwarePaginator {
        $query = Payment::query()
            ->where('tenant_id', $tenantId)
            ->with([
                'receiver:id,name',
                'invoice' => fn ($builder) => $builder
                    ->withTrashed()
                    ->with([
                        'patient' => fn ($patientQuery) => $patientQuery
                            ->withTrashed()
                            ->select([
                                'id',
                                'tenant_id',
                                'patient_number',
                                'first_name',
                                'last_name',
                            ]),
                    ]),
            ])
            ->withCount('refunds');

        $this->withRefundAggregates($query);

        if (! empty($filters['search'])) {
            $search = trim($filters['search']);

            $query->where(function (Builder $builder) use ($search): void {
                $builder
                    ->where('payment_reference', 'like', "%{$search}%")
                    ->orWhere('id', $search)
                    ->orWhereHas('invoice', function (
                        Builder $invoiceQuery
                    ) use ($search): void {
                        $invoiceQuery
                            ->withTrashed()
                            ->where(function (
                                Builder $invoiceSearch
                            ) use ($search): void {
                                $invoiceSearch
                                    ->where(
                                        'invoice_number',
                                        'like',
                                        "%{$search}%"
                                    )
                                    ->orWhereHas(
                                        'patient',
                                        function (
                                            Builder $patientQuery
                                        ) use ($search): void {
                                            $patientQuery
                                                ->withTrashed()
                                                ->where(function (
                                                    Builder $patientSearch
                                                ) use ($search): void {
                                                    $patientSearch
                                                        ->where(
                                                            'patient_number',
                                                            'like',
                                                            "%{$search}%"
                                                        )
                                                        ->orWhere(
                                                            'first_name',
                                                            'like',
                                                            "%{$search}%"
                                                        )
                                                        ->orWhere(
                                                            'last_name',
                                                            'like',
                                                            "%{$search}%"
                                                        );
                                                });
                                        }
                                    );
                            });
                    });
            });
        }

        $status = $filters['status'] ?? 'all';

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        if (! empty($filters['method'])) {
            $query->where('method', $filters['method']);
        }

        if (! empty($filters['invoice_id'])) {
            $query->where('invoice_id', (int) $filters['invoice_id']);
        }

        if (! empty($filters['from_date'])) {
            $query->whereDate(
                'paid_at',
                '>=',
                $filters['from_date']
            );
        }

        if (! empty($filters['to_date'])) {
            $query->whereDate(
                'paid_at',
                '<=',
                $filters['to_date']
            );
        }

        return $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate((int) ($filters['per_page'] ?? 15))
            ->withQueryString()
            ->through(
                fn (Payment $payment): array => $this->presentSummary($payment)
            );
    }

    /**
     * Return payable invoices for the payment creation interface.
     *
     * Pending payments reserve part of the outstanding amount.
     */
    public function invoiceOptions(
        int $tenantId,
        ?string $search = null
    ): array {
        $query = Invoice::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('status', [
                'issued',
                'partially_paid',
                'overdue',
            ])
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
            ->withSum([
                'payments as pending_payment_amount' => fn (
                    Builder $builder
                ) => $builder->where('status', 'pending'),
            ], 'amount');

        if ($search !== null && trim($search) !== '') {
            $term = trim($search);

            $query->where(function (Builder $builder) use ($term): void {
                $builder
                    ->where(
                        'invoice_number',
                        'like',
                        "%{$term}%"
                    )
                    ->orWhereHas('patient', function (
                        Builder $patientQuery
                    ) use ($term): void {
                        $patientQuery
                            ->withTrashed()
                            ->where(function (
                                Builder $patientSearch
                            ) use ($term): void {
                                $patientSearch
                                    ->where(
                                        'patient_number',
                                        'like',
                                        "%{$term}%"
                                    )
                                    ->orWhere(
                                        'first_name',
                                        'like',
                                        "%{$term}%"
                                    )
                                    ->orWhere(
                                        'last_name',
                                        'like',
                                        "%{$term}%"
                                    );
                            });
                    });
            });
        }

        $invoices = $query
            ->orderByDesc('issue_date')
            ->orderByDesc('id')
            ->limit(100)
            ->get();

        $options = $invoices
            ->map(function (Invoice $invoice): ?array {
                $totalCents = $this->toCents($invoice->total);
                $paidCents = $this->toCents($invoice->amount_paid);
                $pendingCents = $this->toCents(
                    $invoice->pending_payment_amount ?? '0.00'
                );

                $availableCents = max(
                    0,
                    $totalCents - $paidCents - $pendingCents
                );

                if ($availableCents <= 0) {
                    return null;
                }

                return [
                    'id' => $invoice->id,
                    'invoice_number' => $invoice->invoice_number,
                    'status' => $invoice->status,
                    'issue_date' => $invoice->issue_date?->toDateString(),
                    'due_date' => $invoice->due_date?->toDateString(),
                    'currency' => $invoice->currency,
                    'total' => $invoice->total,
                    'amount_paid' => $invoice->amount_paid,
                    'amount_due' => $this->fromCents(
                        max(0, $totalCents - $paidCents)
                    ),
                    'amount_available' => $this->fromCents(
                        $availableCents
                    ),
                    'patient' => $this->presentPatient(
                        $invoice->patient
                    ),
                ];
            })
            ->filter()
            ->values()
            ->all();

        return [
            'invoices' => $options,
        ];
    }

    /**
     * Return a payment and its complete refund history.
     */
    public function find(
        int $tenantId,
        int $paymentId
    ): array {
        $query = Payment::query()
            ->where('tenant_id', $tenantId)
            ->with([
                'receiver:id,name',

                /*
                 * Relationship callbacks must not type-hint Builder.
                 * Laravel passes the Eloquent relationship instance.
                 */
                'invoice' => fn ($builder) => $builder
                    ->withTrashed()
                    ->with([
                        'patient' => fn ($patientQuery) => $patientQuery
                            ->withTrashed()
                            ->select([
                                'id',
                                'tenant_id',
                                'patient_number',
                                'first_name',
                                'last_name',
                            ]),
                    ]),

                'refunds' => fn ($builder) => $builder
                    ->with(['creator:id,name'])
                    ->orderByDesc('id'),
            ])
            ->withCount('refunds');

        $this->withRefundAggregates($query);

        $payment = $query->findOrFail($paymentId);

        return $this->presentDetail($payment);
    }

    /**
     * Register a payment against an issued invoice.
     *
     * A pending payment reserves the corresponding amount.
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
             * Lock the invoice to serialize financial operations
             * and prevent concurrent overpayments.
             */
            $invoice = Invoice::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail((int) $data['invoice_id']);

            $this->assertPayableInvoice($invoice);

            $amountCents = $this->toCents($data['amount']);

            if ($amountCents <= 0) {
                throw ValidationException::withMessages([
                    'amount' => [
                        'L’importo del pagamento deve essere maggiore di zero.',
                    ],
                ]);
            }

            $totalCents = $this->toCents($invoice->total);
            $paidCents = $this->toCents($invoice->amount_paid);

            $pendingCents = $this->pendingPaymentsCents(
                $tenantId,
                (int) $invoice->id
            );

            $availableCents = $totalCents
                - $paidCents
                - $pendingCents;

            if ($amountCents > $availableCents) {
                throw ValidationException::withMessages([
                    'amount' => [
                        'L’importo supera il saldo ancora disponibile della fattura.',
                    ],
                ]);
            }

            $status = $data['status'] ?? 'completed';

            if (! in_array($status, ['pending', 'completed'], true)) {
                throw ValidationException::withMessages([
                    'status' => [
                        'Lo stato iniziale può essere in attesa oppure completato.',
                    ],
                ]);
            }

            $payment = Payment::create([
                'tenant_id' => $tenantId,
                'invoice_id' => $invoice->id,
                'payment_reference' => $data['payment_reference'] ?? null,
                'amount' => $this->fromCents($amountCents),
                'currency' => $invoice->currency,
                'method' => $data['method'],
                'status' => $status,
                'paid_at' => $status === 'completed'
                    ? ($data['paid_at'] ?? now())
                    : null,
                'notes' => $data['notes'] ?? null,
                'received_by' => $userId,
            ]);

            $this->recalculateInvoice($invoice);

            return $this->find($tenantId, (int) $payment->id);
        });
    }

    /**
     * Complete or fail a pending payment.
     *
     * Completed payments are immutable. Reversals must be
     * registered as separate refund records.
     */
    public function updateStatus(
        int $tenantId,
        int $paymentId,
        string $status
    ): array {
        if (! in_array($status, ['completed', 'failed'], true)) {
            throw ValidationException::withMessages([
                'status' => [
                    'Lo stato può essere completato oppure fallito.',
                ],
            ]);
        }

        return DB::transaction(function () use (
            $tenantId,
            $paymentId,
            $status
        ): array {
            $initialPayment = Payment::query()
                ->where('tenant_id', $tenantId)
                ->findOrFail($paymentId);

            $invoice = Invoice::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($initialPayment->invoice_id);

            $payment = Payment::query()
                ->where('tenant_id', $tenantId)
                ->where('invoice_id', $invoice->id)
                ->lockForUpdate()
                ->findOrFail($paymentId);

            if ($payment->status !== 'pending') {
                throw ValidationException::withMessages([
                    'status' => [
                        'Soltanto i pagamenti in attesa possono essere completati o contrassegnati come falliti.',
                    ],
                ]);
            }

            $this->assertPayableInvoice($invoice);

            $payment->status = $status;
            $payment->paid_at = $status === 'completed'
                ? now()
                : null;
            $payment->save();

            $this->recalculateInvoice($invoice);

            return $this->find($tenantId, $paymentId);
        });
    }

    /**
     * Register a refund against a completed payment.
     *
     * Pending refunds reserve refundable funds but do not
     * reduce the amount collected by the clinic.
     */
    public function createRefund(
        int $tenantId,
        int $userId,
        int $paymentId,
        array $data
    ): array {
        return DB::transaction(function () use (
            $tenantId,
            $userId,
            $paymentId,
            $data
        ): array {
            $initialPayment = Payment::query()
                ->where('tenant_id', $tenantId)
                ->findOrFail($paymentId);

            $invoice = Invoice::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($initialPayment->invoice_id);

            $payment = Payment::query()
                ->where('tenant_id', $tenantId)
                ->where('invoice_id', $invoice->id)
                ->lockForUpdate()
                ->findOrFail($paymentId);

            if (! in_array(
                $payment->status,
                ['completed', 'partially_refunded'],
                true
            )) {
                throw ValidationException::withMessages([
                    'payment' => [
                        'È possibile rimborsare soltanto un pagamento completato e non interamente rimborsato.',
                    ],
                ]);
            }

            $amountCents = $this->toCents($data['amount']);

            if ($amountCents <= 0) {
                throw ValidationException::withMessages([
                    'amount' => [
                        'L’importo del rimborso deve essere maggiore di zero.',
                    ],
                ]);
            }

            $paymentAmountCents = $this->toCents($payment->amount);

            $completedRefundsCents = $this->refundsCents(
                $tenantId,
                (int) $payment->id,
                'completed'
            );

            $pendingRefundsCents = $this->refundsCents(
                $tenantId,
                (int) $payment->id,
                'pending'
            );

            $refundableCents = $paymentAmountCents
                - $completedRefundsCents
                - $pendingRefundsCents;

            if ($amountCents > $refundableCents) {
                throw ValidationException::withMessages([
                    'amount' => [
                        'L’importo supera la somma ancora rimborsabile del pagamento.',
                    ],
                ]);
            }

            $status = $data['status'] ?? 'pending';

            if (! in_array($status, ['pending', 'completed'], true)) {
                throw ValidationException::withMessages([
                    'status' => [
                        'Lo stato iniziale del rimborso può essere in attesa oppure completato.',
                    ],
                ]);
            }

            $refund = PaymentRefund::create([
                'tenant_id' => $tenantId,
                'payment_id' => $payment->id,
                'refund_reference' => $data['refund_reference'] ?? null,
                'amount' => $this->fromCents($amountCents),
                'currency' => $payment->currency,
                'method' => $data['method'] ?? $payment->method,
                'status' => $status,
                'refunded_at' => $status === 'completed'
                    ? ($data['refunded_at'] ?? now())
                    : null,
                'reason' => trim($data['reason']),
                'notes' => $data['notes'] ?? null,
                'created_by' => $userId,
            ]);

            if ($status === 'completed') {
                $this->recalculatePaymentStatus($payment);
                $this->recalculateInvoice($invoice);
            }

            return $this->find($tenantId, $paymentId);
        });
    }

    /**
     * Complete or fail a pending refund.
     */
    public function updateRefundStatus(
        int $tenantId,
        int $paymentId,
        int $refundId,
        string $status
    ): array {
        if (! in_array($status, ['completed', 'failed'], true)) {
            throw ValidationException::withMessages([
                'status' => [
                    'Lo stato può essere completato oppure fallito.',
                ],
            ]);
        }

        return DB::transaction(function () use (
            $tenantId,
            $paymentId,
            $refundId,
            $status
        ): array {
            $initialPayment = Payment::query()
                ->where('tenant_id', $tenantId)
                ->findOrFail($paymentId);

            $invoice = Invoice::query()
                ->where('tenant_id', $tenantId)
                ->lockForUpdate()
                ->findOrFail($initialPayment->invoice_id);

            $payment = Payment::query()
                ->where('tenant_id', $tenantId)
                ->where('invoice_id', $invoice->id)
                ->lockForUpdate()
                ->findOrFail($paymentId);

            $refund = PaymentRefund::query()
                ->where('tenant_id', $tenantId)
                ->where('payment_id', $payment->id)
                ->lockForUpdate()
                ->findOrFail($refundId);

            if ($refund->status !== 'pending') {
                throw ValidationException::withMessages([
                    'status' => [
                        'Soltanto i rimborsi in attesa possono essere completati o contrassegnati come falliti.',
                    ],
                ]);
            }

            $refund->status = $status;
            $refund->refunded_at = $status === 'completed'
                ? now()
                : null;
            $refund->save();

            $this->recalculatePaymentStatus($payment);
            $this->recalculateInvoice($invoice);

            return $this->find($tenantId, $paymentId);
        });
    }

    /**
     * Apply refund sums to a payment query.
     */
    private function withRefundAggregates(Builder $query): void
    {
        $query
            ->withSum([
                'refunds as refunded_amount' => fn (
                    Builder $builder
                ) => $builder->where('status', 'completed'),
            ], 'amount')
            ->withSum([
                'refunds as pending_refund_amount' => fn (
                    Builder $builder
                ) => $builder->where('status', 'pending'),
            ], 'amount');
    }

    /**
     * Calculate the amount reserved by pending payments.
     */
    private function pendingPaymentsCents(
        int $tenantId,
        int $invoiceId
    ): int {
        $amount = Payment::query()
            ->where('tenant_id', $tenantId)
            ->where('invoice_id', $invoiceId)
            ->where('status', 'pending')
            ->sum('amount');

        return $this->toCents($amount);
    }

    /**
     * Calculate refunds for one payment and one status.
     */
    private function refundsCents(
        int $tenantId,
        int $paymentId,
        string $status
    ): int {
        $amount = PaymentRefund::query()
            ->where('tenant_id', $tenantId)
            ->where('payment_id', $paymentId)
            ->where('status', $status)
            ->sum('amount');

        return $this->toCents($amount);
    }

    /**
     * Synchronize the payment status with completed refunds.
     */
    private function recalculatePaymentStatus(Payment $payment): void
    {
        $paymentAmountCents = $this->toCents($payment->amount);

        $refundedCents = $this->refundsCents(
            (int) $payment->tenant_id,
            (int) $payment->id,
            'completed'
        );

        if ($refundedCents >= $paymentAmountCents) {
            $payment->status = 'refunded';
        } elseif ($refundedCents > 0) {
            $payment->status = 'partially_refunded';
        } else {
            $payment->status = 'completed';
        }

        $payment->save();
    }

    /**
     * Recalculate the net amount collected for an invoice.
     *
     * Historical payment rows are never deleted or overwritten.
     */
    private function recalculateInvoice(Invoice $invoice): void
    {
        $tenantId = (int) $invoice->tenant_id;
        $invoiceId = (int) $invoice->id;

        $grossPayments = Payment::query()
            ->where('tenant_id', $tenantId)
            ->where('invoice_id', $invoiceId)
            ->whereIn('status', [
                'completed',
                'partially_refunded',
                'refunded',
            ])
            ->sum('amount');

        $completedRefunds = PaymentRefund::query()
            ->where('tenant_id', $tenantId)
            ->where('status', 'completed')
            ->whereHas('payment', function (Builder $builder) use (
                $tenantId,
                $invoiceId
            ): void {
                $builder
                    ->where('tenant_id', $tenantId)
                    ->where('invoice_id', $invoiceId);
            })
            ->sum('amount');

        $grossCents = $this->toCents($grossPayments);
        $refundCents = $this->toCents($completedRefunds);

        $netPaidCents = max(
            0,
            $grossCents - $refundCents
        );

        $totalCents = $this->toCents($invoice->total);

        $netPaidCents = min(
            $netPaidCents,
            $totalCents
        );

        $outstandingCents = $totalCents - $netPaidCents;

        $invoice->amount_paid = $this->fromCents($netPaidCents);

        if ($outstandingCents <= 0) {
            $invoice->status = 'paid';
        } elseif (
            $invoice->due_date !== null
            && $invoice->due_date->toDateString() < now()->toDateString()
        ) {
            $invoice->status = 'overdue';
        } elseif ($netPaidCents > 0) {
            $invoice->status = 'partially_paid';
        } else {
            $invoice->status = 'issued';
        }

        $invoice->save();
    }

    /**
     * Ensure only issued invoices with a balance can receive payments.
     */
    private function assertPayableInvoice(Invoice $invoice): void
    {
        if (! in_array(
            $invoice->status,
            ['issued', 'partially_paid', 'overdue'],
            true
        )) {
            throw ValidationException::withMessages([
                'invoice_id' => [
                    'Puoi registrare pagamenti soltanto su fatture emesse e non ancora saldate o annullate.',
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
                'amount' => [
                    'L’importo indicato non è valido.',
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

        if (
            $cents < 0
            || $cents > self::MAX_AMOUNT_CENTS
        ) {
            throw ValidationException::withMessages([
                'amount' => [
                    'L’importo supera il limite consentito.',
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
     * Present a payment summary.
     */
    private function presentSummary(Payment $payment): array
    {
        $amountCents = $this->toCents($payment->amount);

        $refundedCents = $this->toCents(
            $payment->refunded_amount ?? '0.00'
        );

        $pendingRefundCents = $this->toCents(
            $payment->pending_refund_amount ?? '0.00'
        );

        $netAmountCents = in_array(
            $payment->status,
            ['completed', 'partially_refunded', 'refunded'],
            true
        )
            ? max(0, $amountCents - $refundedCents)
            : 0;

        return [
            'id' => $payment->id,
            'invoice_id' => $payment->invoice_id,
            'payment_reference' => $payment->payment_reference,
            'amount' => $payment->amount,
            'amount_refunded' => $this->fromCents($refundedCents),
            'amount_net' => $this->fromCents($netAmountCents),
            'amount_refundable' => $this->fromCents(
                max(
                    0,
                    $amountCents
                        - $refundedCents
                        - $pendingRefundCents
                )
            ),
            'currency' => $payment->currency,
            'method' => $payment->method,
            'status' => $payment->status,
            'paid_at' => $payment->paid_at?->toIso8601String(),
            'notes' => $payment->notes,
            'refunds_count' => $payment->refunds_count ?? 0,
            'receiver_name' => $payment->receiver?->name,
            'invoice' => $this->presentInvoice(
                $payment->invoice
            ),
            'created_at' => $payment->created_at?->toIso8601String(),
        ];
    }

    /**
     * Present a complete payment detail.
     */
    private function presentDetail(Payment $payment): array
    {
        return [
            ...$this->presentSummary($payment),

            'receiver_id' => $payment->received_by,

            'refunds' => $payment->refunds
                ->map(
                    fn (PaymentRefund $refund): array => [
                        'id' => $refund->id,
                        'refund_reference' => $refund->refund_reference,
                        'amount' => $refund->amount,
                        'currency' => $refund->currency,
                        'method' => $refund->method,
                        'status' => $refund->status,
                        'refunded_at' => $refund->refunded_at
                            ?->toIso8601String(),
                        'reason' => $refund->reason,
                        'notes' => $refund->notes,
                        'created_by' => $refund->created_by,
                        'creator_name' => $refund->creator?->name,
                        'created_at' => $refund->created_at?->toIso8601String(),
                    ]
                )
                ->values()
                ->all(),
        ];
    }

    /**
     * Present the invoice linked to a payment.
     */
    private function presentInvoice(?Invoice $invoice): ?array
    {
        if ($invoice === null) {
            return null;
        }

        return [
            'id' => $invoice->id,
            'invoice_number' => $invoice->invoice_number,
            'status' => $invoice->status,
            'issue_date' => $invoice->issue_date?->toDateString(),
            'due_date' => $invoice->due_date?->toDateString(),
            'total' => $invoice->total,
            'amount_paid' => $invoice->amount_paid,
            'currency' => $invoice->currency,
            'patient' => $this->presentPatient($invoice->patient),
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
