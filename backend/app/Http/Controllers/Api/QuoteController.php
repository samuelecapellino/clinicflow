<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\QuoteService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class QuoteController extends Controller
{
    /**
     * Return the paginated quote directory.
     */
    public function index(
        Request $request,
        QuoteService $service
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
                    'sent',
                    'accepted',
                    'rejected',
                    'expired',
                    'cancelled',
                ]),
            ],
            'patient_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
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
            'quotes' => $service->paginate(
                (int) $membership->tenant_id,
                $filters
            ),
        ]);
    }

    /**
     * Return the minimum information needed by the quote form.
     */
    public function options(
        Request $request,
        QuoteService $service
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
     * Create a new quote.
     */
    public function store(
        Request $request,
        QuoteService $service
    ): JsonResponse {
        $membership = $this->membership($request);
        $tenantId = (int) $membership->tenant_id;

        $data = $this->validateQuotePayload(
            $request,
            $tenantId
        );

        $quote = $service->create(
            $tenantId,
            (int) $request->user()->id,
            $data
        );

        return response()->json([
            'message' => 'Preventivo creato correttamente.',
            'quote' => $quote,
        ], 201);
    }

    /**
     * Return a quote detail.
     */
    public function show(
        Request $request,
        int $quote,
        QuoteService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        return response()->json([
            'quote' => $service->find(
                (int) $membership->tenant_id,
                $quote
            ),
        ]);
    }

    /**
     * Update an existing draft quote.
     */
    public function update(
        Request $request,
        int $quote,
        QuoteService $service
    ): JsonResponse {
        $membership = $this->membership($request);
        $tenantId = (int) $membership->tenant_id;

        $data = $this->validateQuotePayload(
            $request,
            $tenantId
        );

        $updated = $service->update(
            $tenantId,
            $quote,
            $data
        );

        return response()->json([
            'message' => 'Preventivo aggiornato correttamente.',
            'quote' => $updated,
        ]);
    }

    /**
     * Update a quote lifecycle status.
     */
    public function updateStatus(
        Request $request,
        int $quote,
        QuoteService $service
    ): JsonResponse {
        $membership = $this->membership($request);

        $data = $request->validate([
            'status' => [
                'required',
                Rule::in([
                    'sent',
                    'accepted',
                    'rejected',
                    'expired',
                    'cancelled',
                ]),
            ],
        ]);

        $updated = $service->updateStatus(
            (int) $membership->tenant_id,
            $quote,
            $data['status']
        );

        $message = match ($updated['status']) {
            'sent' => 'Preventivo contrassegnato come inviato.',
            'accepted' => 'Preventivo accettato correttamente.',
            'rejected' => 'Preventivo rifiutato.',
            'expired' => 'Preventivo contrassegnato come scaduto.',
            'cancelled' => 'Preventivo annullato.',
            default => 'Stato del preventivo aggiornato.',
        };

        return response()->json([
            'message' => $message,
            'quote' => $updated,
        ]);
    }

    /**
     * Validate the quote data and its line items.
     */
    private function validateQuotePayload(
        Request $request,
        int $tenantId
    ): array {
        $data = $request->validate([
            'patient_id' => [
                'required',
                'integer',
                'min:1',
                Rule::exists('patients', 'id')
                    ->where('tenant_id', $tenantId)
                    ->where('is_active', true),
            ],

            'issue_date' => [
                'required',
                'date_format:Y-m-d',
            ],

            'valid_until' => [
                'sometimes',
                'nullable',
                'date_format:Y-m-d',
                'after_or_equal:issue_date',
            ],

            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:20000',
            ],

            'items' => [
                'required',
                'array',
                'min:1',
                'max:100',
            ],

            'items.*' => [
                'required',
                'array:treatment_id,description,quantity,unit_price,discount_amount,tax_rate',
            ],

            'items.*.treatment_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
                Rule::exists('treatments', 'id')
                    ->where('tenant_id', $tenantId)
                    ->where('is_active', true),
            ],

            'items.*.description' => [
                'sometimes',
                'nullable',
                'string',
                'max:255',
            ],

            'items.*.quantity' => [
                'required',
                'integer',
                'between:1,65535',
            ],

            'items.*.unit_price' => [
                'sometimes',
                'nullable',
                'numeric',
                'decimal:0,2',
                'min:0',
                'max:9999999999.99',
            ],

            'items.*.discount_amount' => [
                'sometimes',
                'nullable',
                'numeric',
                'decimal:0,2',
                'min:0',
                'max:9999999999.99',
            ],

            'items.*.tax_rate' => [
                'sometimes',
                'nullable',
                'numeric',
                'decimal:0,2',
                'min:0',
                'max:100',
            ],
        ]);

        /*
         * A catalog-linked item uses the name and price
         * stored in the backend catalog.
         *
         * A manually entered item must provide both
         * its description and unit price.
         */
        foreach ($data['items'] as $index => $item) {
            $treatmentId = $item['treatment_id'] ?? null;

            if ($treatmentId === null) {
                $description = trim(
                    (string) ($item['description'] ?? '')
                );

                if ($description === '') {
                    throw ValidationException::withMessages([
                        "items.{$index}.description" => [
                            'Inserisci la descrizione della prestazione.',
                        ],
                    ]);
                }

                if (
                    ! array_key_exists('unit_price', $item)
                    || $item['unit_price'] === null
                    || $item['unit_price'] === ''
                ) {
                    throw ValidationException::withMessages([
                        "items.{$index}.unit_price" => [
                            'Inserisci il prezzo della prestazione.',
                        ],
                    ]);
                }
            }
        }

        return $data;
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