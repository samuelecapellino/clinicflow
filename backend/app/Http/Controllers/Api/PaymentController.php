<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\NotificationService;
use App\Services\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PaymentController extends Controller
{
    /**
     * Return the paginated payment directory.
     */
    public function index(
        Request $request,
        PaymentService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $filters = $request->validate([
            'search' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
            'status' => [
                'sometimes',
                Rule::in([
                    'all',
                    'pending',
                    'completed',
                    'failed',
                    'refunded',
                    'partially_refunded',
                ]),
            ],
            'method' => [
                'sometimes',
                'nullable',
                Rule::in([
                    'cash',
                    'card',
                    'bank_transfer',
                    'online',
                    'other',
                ]),
            ],
            'invoice_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
            ],
            'from_date' => [
                'sometimes',
                'nullable',
                'date_format:Y-m-d',
            ],
            'to_date' => [
                'sometimes',
                'nullable',
                'date_format:Y-m-d',
            ],
            'per_page' => [
                'sometimes',
                'integer',
                'between:5,100',
            ],
            'page' => [
                'sometimes',
                'integer',
                'min:1',
            ],
        ]);

        return response()->json([
            'payments' => $service->paginate(
                (int) $membership->tenant_id,
                $filters
            ),
        ]);
    }

    /**
     * Return invoices available for payment registration.
     */
    public function invoiceOptions(
        Request $request,
        PaymentService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $filters = $request->validate([
            'search' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
        ]);

        return response()->json([
            'options' => $service->invoiceOptions(
                (int) $membership->tenant_id,
                $filters['search'] ?? null
            ),
        ]);
    }

    /**
     * Register a new payment.
     *
     * A payment can be created as pending or completed.
     */
    public function store(
        Request $request,
        PaymentService $service,
        NotificationService $notificationService
    ): JsonResponse {
        $membership = $this->membership($request);

        $tenantId = (int) $membership->tenant_id;

        $data = $request->validate([
            'invoice_id' => [
                'required',
                'integer',
                'min:1',
                Rule::exists('invoices', 'id')
                    ->where('tenant_id', $tenantId)
                    ->whereNull('deleted_at'),
            ],
            'amount' => [
                'required',
                'numeric',
                'gt:0',
                'max:9999999999.99',
                'decimal:0,2',
            ],
            'method' => [
                'required',
                Rule::in([
                    'cash',
                    'card',
                    'bank_transfer',
                    'online',
                    'other',
                ]),
            ],
            'status' => [
                'sometimes',
                Rule::in([
                    'pending',
                    'completed',
                ]),
            ],
            'payment_reference' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
            'paid_at' => [
                'sometimes',
                'nullable',
                'date',
            ],
            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
        ]);

        $payment = $service->create(
            $tenantId,
            (int) $request->user()->id,
            $data
        );

        $notificationService->notifyByPermissionSafely(
            $tenantId,
            'payments.view',
            [
                'type' => 'payment',
                'title' => 'Nuovo pagamento registrato',
                'message' => 'È stato registrato un nuovo pagamento.',
                'data' => [
                    'payment_id' => (int) $payment['id'],
                    'status' => $payment['status'],
                ],
            ],
            'payment:'.$payment['id'].':created',
            (int) $request->user()->id
        );

        return response()->json([
            'message' => 'Pagamento registrato correttamente.',
            'payment' => $payment,
        ], 201);
    }

    /**
     * Return a payment and its complete refund history.
     */
    public function show(
        Request $request,
        int $payment,
        PaymentService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        return response()->json([
            'payment' => $service->find(
                (int) $membership->tenant_id,
                $payment
            ),
        ]);
    }

    /**
     * Complete or fail a pending payment.
     */
    public function updateStatus(
        Request $request,
        int $payment,
        PaymentService $service,
        NotificationService $notificationService
    ): JsonResponse {
        $membership = $this->membership($request);

        $data = $request->validate([
            'status' => [
                'required',
                Rule::in([
                    'completed',
                    'failed',
                ]),
            ],
        ]);

        $updated = $service->updateStatus(
            (int) $membership->tenant_id,
            $payment,
            $data['status']
        );

        $notificationService->notifyByPermissionSafely(
            (int) $membership->tenant_id,
            'payments.view',
            [
                'type' => 'payment',
                'title' => 'Stato del pagamento aggiornato',
                'message' => $data['status'] === 'completed'
                    ? 'Un pagamento è stato completato.'
                    : 'Un pagamento è stato contrassegnato come fallito.',
                'data' => [
                    'payment_id' => $payment,
                    'status' => $data['status'],
                ],
            ],
            'payment:'.$payment.':status:'.$data['status'],
            (int) $request->user()->id
        );

        return response()->json([
            'message' => $data['status'] === 'completed'
                ? 'Pagamento completato correttamente.'
                : 'Pagamento contrassegnato come fallito.',
            'payment' => $updated,
        ]);
    }

    /**
     * Register a refund against a payment.
     *
     * Refunds can initially be pending or completed.
     */
    public function storeRefund(
        Request $request,
        int $payment,
        PaymentService $service,
        NotificationService $notificationService
    ): JsonResponse {
        $membership = $this->membership($request);

        $data = $request->validate([
            'amount' => [
                'required',
                'numeric',
                'gt:0',
                'max:9999999999.99',
                'decimal:0,2',
            ],
            'method' => [
                'sometimes',
                'nullable',
                Rule::in([
                    'cash',
                    'card',
                    'bank_transfer',
                    'online',
                    'other',
                ]),
            ],
            'status' => [
                'sometimes',
                Rule::in([
                    'pending',
                    'completed',
                ]),
            ],
            'refund_reference' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
            'refunded_at' => [
                'sometimes',
                'nullable',
                'date',
            ],
            'reason' => [
                'required',
                'string',
                'min:5',
                'max:2000',
            ],
            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
        ]);

        $refund = $service->createRefund(
            (int) $membership->tenant_id,
            (int) $request->user()->id,
            $payment,
            $data
        );

        /*
         * PaymentService returns the payment detail with refunds
         * ordered by descending ID. The newly created refund is first.
         */
        $createdRefund = $refund['refunds'][0] ?? null;

        if (
            is_array($createdRefund)
            && isset($createdRefund['id'])
        ) {
            $notificationService->notifyByPermissionSafely(
                (int) $membership->tenant_id,
                'payments.view',
                [
                    'type' => 'refund',
                    'title' => 'Nuovo rimborso registrato',
                    'message' => 'È stata registrata una nuova operazione di rimborso.',
                    'data' => [
                        'payment_id' => $payment,
                        'refund_id' => (int) $createdRefund['id'],
                        'status' => $createdRefund['status'],
                    ],
                ],
                'refund:'.$createdRefund['id'].':created',
                (int) $request->user()->id
            );
        }

        return response()->json([
            'message' => 'Rimborso registrato correttamente.',
            'payment' => $refund,
        ], 201);
    }

    /**
     * Complete or fail a pending refund.
     */
    public function updateRefundStatus(
        Request $request,
        int $payment,
        int $refund,
        PaymentService $service,
        NotificationService $notificationService
    ): JsonResponse {
        $membership = $this->membership($request);

        $data = $request->validate([
            'status' => [
                'required',
                Rule::in([
                    'completed',
                    'failed',
                ]),
            ],
        ]);

        $updated = $service->updateRefundStatus(
            (int) $membership->tenant_id,
            $payment,
            $refund,
            $data['status']
        );

        /*
         * Retrieve the exact refund from the updated payment detail.
         * Do not create a notification if the refund is not present.
         */
        $refundDetails = collect($updated['refunds'] ?? [])
            ->first(
                fn (array $item): bool => (int) ($item['id'] ?? 0) === $refund
            );

        if ($refundDetails !== null) {
            $notificationService->notifyByPermissionSafely(
                (int) $membership->tenant_id,
                'payments.view',
                [
                    'type' => 'refund',
                    'title' => 'Stato del rimborso aggiornato',
                    'message' => $refundDetails['status'] === 'completed'
                        ? 'Un rimborso è stato completato.'
                        : 'Un rimborso è stato contrassegnato come fallito.',
                    'data' => [
                        'payment_id' => $payment,
                        'refund_id' => $refund,
                        'status' => $refundDetails['status'],
                    ],
                ],
                'refund:'.$refund.':status:'.$refundDetails['status'],
                (int) $request->user()->id
            );
        }

        return response()->json([
            'message' => $data['status'] === 'completed'
                ? 'Rimborso completato correttamente.'
                : 'Rimborso contrassegnato come fallito.',
            'payment' => $updated,
        ]);
    }

    /**
     * Retrieve the active tenant membership.
     */
    private function membership(Request $request): TenantUser
    {
        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        abort_unless(
            $membership instanceof TenantUser,
            403,
            'Contesto dello studio non disponibile.'
        );

        return $membership;
    }
}
