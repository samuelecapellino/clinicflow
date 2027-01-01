<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\InvoiceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InvoiceController extends Controller
{
    /**
     * Return the paginated invoice directory.
     */
    public function index(
        Request $request,
        InvoiceService $service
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
                    'draft',
                    'issued',
                    'partially_paid',
                    'paid',
                    'overdue',
                    'void',
                ]),
            ],
            'patient_id' => [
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
            'invoices' => $service->paginate(
                (int) $membership->tenant_id,
                $filters
            ),
        ]);
    }

    /**
     * Return accepted quotes available for invoice creation.
     */
    public function options(
        Request $request,
        InvoiceService $service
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
            'options' => $service->options(
                (int) $membership->tenant_id,
                $filters['search'] ?? null
            ),
        ]);
    }

    /**
     * Create an invoice from an accepted quote.
     */
    public function store(
        Request $request,
        InvoiceService $service
    ): JsonResponse {
        $membership = $this->membership($request);
        $tenantId = (int) $membership->tenant_id;

        $data = $request->validate([
            'quote_id' => [
                'required',
                'integer',
                'min:1',
                Rule::exists('quotes', 'id')
                    ->where('tenant_id', $tenantId)
                    ->where('status', 'accepted')
                    ->whereNull('deleted_at'),
            ],
            'issue_date' => [
                'sometimes',
                'required',
                'date_format:Y-m-d',
            ],
            'due_date' => [
                'sometimes',
                'nullable',
                'date_format:Y-m-d',
            ],
            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
        ]);

        $invoice = $service->createFromQuote(
            $tenantId,
            (int) $request->user()->id,
            (int) $data['quote_id'],
            $data
        );

        return response()->json([
            'message' => 'Fattura creata correttamente.',
            'invoice' => $invoice,
        ], 201);
    }

    /**
     * Return an invoice detail.
     */
    public function show(
        Request $request,
        int $invoice,
        InvoiceService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        return response()->json([
            'invoice' => $service->find(
                (int) $membership->tenant_id,
                $invoice
            ),
        ]);
    }

    /**
     * Update a draft invoice.
     */
    public function update(
        Request $request,
        int $invoice,
        InvoiceService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $data = $request->validate([
            'issue_date' => [
                'sometimes',
                'required',
                'date_format:Y-m-d',
            ],
            'due_date' => [
                'sometimes',
                'nullable',
                'date_format:Y-m-d',
            ],
            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],
        ]);

        $updated = $service->updateDraft(
            (int) $membership->tenant_id,
            $invoice,
            $data
        );

        return response()->json([
            'message' => 'Fattura aggiornata correttamente.',
            'invoice' => $updated,
        ]);
    }

    /**
     * Issue a draft invoice.
     */
    public function issue(
        Request $request,
        int $invoice,
        InvoiceService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $issued = $service->issue(
            (int) $membership->tenant_id,
            $invoice
        );

        return response()->json([
            'message' => 'Fattura emessa correttamente.',
            'invoice' => $issued,
        ]);
    }

    /**
     * Void an invoice with a mandatory reason.
     */
    public function void(
        Request $request,
        int $invoice,
        InvoiceService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $data = $request->validate([
            'reason' => [
                'required',
                'string',
                'min:5',
                'max:2000',
            ],
        ]);

        $voided = $service->void(
            (int) $membership->tenant_id,
            $invoice,
            $data['reason']
        );

        return response()->json([
            'message' => 'Fattura annullata correttamente.',
            'invoice' => $voided,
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