<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\Patient;
use App\Models\Payment;
use App\Models\Permission;
use App\Models\Quote;
use App\Models\QuoteItem;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class InvoiceApiTest extends TestCase
{
    use RefreshDatabase;

    private function invoicePermissions(): array
    {
        return [
            'invoices.view',
            'invoices.create',
            'invoices.update',
            'invoices.issue',
            'invoices.void',
        ];
    }

    private function createContext(
        string $suffix,
        array $permissions,
        string $roleSlug = 'owner'
    ): array {
        $tenant = Tenant::create([
            'name' => 'Invoice Studio ' . $suffix,
            'slug' => 'invoice-studio-' . strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => ucfirst($roleSlug) . ' ' . $suffix,
            'slug' => $roleSlug,
            'scope' => 'tenant',
            'description' => 'Invoice API test role.',
        ]);

        $user = User::create([
            'name' => 'User ' . $suffix,
            'email' => strtolower($suffix) . '@invoice-test.example',
            'password' => 'ClinicFlow-Test-2026!',
        ]);

        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();

        $membership = TenantUser::create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'role_id' => $role->id,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        foreach ($permissions as $slug) {
            $permission = Permission::firstOrCreate(
                ['slug' => $slug],
                [
                    'name' => $slug,
                    'scope' => 'tenant',
                    'description' => 'Invoice API test permission.',
                ]
            );

            DB::table('role_permissions')->insertOrIgnore([
                'role_id' => $role->id,
                'permission_id' => $permission->id,
                'created_at' => now(),
            ]);
        }

        return [
            'tenant' => $tenant,
            'role' => $role,
            'user' => $user,
            'membership' => $membership,
        ];
    }

    private function createPatient(
        array $context,
        string $suffix
    ): Patient {
        return Patient::create([
            'tenant_id' => $context['tenant']->id,
            'patient_number' => 'INV-' . strtoupper($suffix),
            'first_name' => 'Mario',
            'last_name' => 'Rossi ' . $suffix,
            'is_active' => true,
        ]);
    }

    /**
     * Create a quote and one representative financial line.
     *
     * The line calculation is:
     * 2 x 75.00 = 150.00
     * Discount = 10.00
     * Tax at 10% on 140.00 = 14.00
     * Line total = 154.00
     */
    private function createQuote(
        array $context,
        Patient $patient,
        string $suffix,
        string $status = 'accepted'
    ): Quote {
        $quote = Quote::create([
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'quote_number' => 'PREV-' . now()->format('Y') . '-'
                . strtoupper(substr(sha1($suffix), 0, 6)),
            'status' => $status,
            'issue_date' => now()->toDateString(),
            'valid_until' => now()->addDays(30)->toDateString(),
            'subtotal' => '150.00',
            'discount_total' => '10.00',
            'tax_total' => '14.00',
            'total' => '154.00',
            'notes' => 'Note del preventivo ' . $suffix,
            'created_by' => $context['user']->id,
        ]);

        QuoteItem::create([
            'tenant_id' => $context['tenant']->id,
            'quote_id' => $quote->id,
            'treatment_id' => null,
            'description' => 'Prestazione dimostrativa ' . $suffix,
            'quantity' => 2,
            'unit_price' => '75.00',
            'discount_amount' => '10.00',
            'tax_rate' => '10.00',
            'line_total' => '154.00',
            'position' => 1,
        ]);

        return $quote;
    }

    private function createInvoiceDirectly(
        array $context,
        Patient $patient,
        string $suffix,
        ?Quote $quote = null,
        array $overrides = []
    ): Invoice {
        return Invoice::create([
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'quote_id' => $quote?->id,
            'invoice_number' => 'FATT-' . now()->format('Y') . '-'
                . strtoupper(substr(sha1($suffix), 0, 6)),
            'status' => 'draft',
            'issue_date' => now()->toDateString(),
            'due_date' => now()->addDays(30)->toDateString(),
            'currency' => 'EUR',
            'subtotal' => '150.00',
            'discount_total' => '10.00',
            'tax_total' => '14.00',
            'total' => '154.00',
            'amount_paid' => '0.00',
            'notes' => null,
            'issued_at' => null,
            'voided_at' => null,
            'void_reason' => null,
            'created_by' => $context['user']->id,
            ...$overrides,
        ]);
    }

    private function createInvoicePayload(Quote $quote): array
    {
        return [
            'quote_id' => $quote->id,
            'issue_date' => now()->toDateString(),
            'due_date' => now()->addDays(30)->toDateString(),
            'notes' => 'Fattura dimostrativa.',
        ];
    }

    public function test_owner_can_create_update_and_issue_invoice_from_accepted_quote(): void
    {
        $context = $this->createContext(
            'InvoiceLifecycle',
            $this->invoicePermissions()
        );

        $patient = $this->createPatient(
            $context,
            'LIFECYCLE'
        );

        $quote = $this->createQuote(
            $context,
            $patient,
            'LIFECYCLE'
        );

        /*
         * Available invoice options must include the accepted quote.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/invoices/options')
            ->assertOk()
            ->assertJsonPath('options.currency', 'EUR')
            ->assertJsonPath(
                'options.quotes.0.quote_number',
                $quote->quote_number
            )
            ->assertJsonPath(
                'options.quotes.0.patient.patient_number',
                $patient->patient_number
            );

        /*
         * Create an invoice from the accepted quote.
         */
        $createResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/invoices',
                $this->createInvoicePayload($quote)
            );

        $createResponse->assertCreated()
            ->assertJsonPath('invoice.status', 'draft')
            ->assertJsonPath('invoice.currency', 'EUR')
            ->assertJsonPath('invoice.subtotal', '150.00')
            ->assertJsonPath('invoice.discount_total', '10.00')
            ->assertJsonPath('invoice.tax_total', '14.00')
            ->assertJsonPath('invoice.total', '154.00')
            ->assertJsonPath('invoice.amount_paid', '0.00')
            ->assertJsonPath('invoice.amount_due', '154.00')
            ->assertJsonPath(
                'invoice.quote.quote_number',
                $quote->quote_number
            )
            ->assertJsonCount(1, 'invoice.items')
            ->assertJsonPath(
                'invoice.items.0.description',
                'Prestazione dimostrativa LIFECYCLE'
            )
            ->assertJsonPath(
                'invoice.items.0.unit_price',
                '75.00'
            )
            ->assertJsonPath(
                'invoice.items.0.line_total',
                '154.00'
            );

        $invoiceId = (int) $createResponse->json('invoice.id');

        $this->assertSame(
            'FATT-' . now()->format('Y') . '-000001',
            $createResponse->json('invoice.invoice_number')
        );

        $this->assertDatabaseHas('invoices', [
            'id' => $invoiceId,
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'quote_id' => $quote->id,
            'status' => 'draft',
            'subtotal' => '150.00',
            'discount_total' => '10.00',
            'tax_total' => '14.00',
            'total' => '154.00',
            'amount_paid' => '0.00',
        ]);

        $this->assertDatabaseHas('invoice_items', [
            'tenant_id' => $context['tenant']->id,
            'invoice_id' => $invoiceId,
            'description' => 'Prestazione dimostrativa LIFECYCLE',
            'quantity' => 2,
            'unit_price' => '75.00',
            'discount_amount' => '10.00',
            'tax_rate' => '10.00',
            'line_total' => '154.00',
            'position' => 1,
        ]);

        /*
         * The accepted quote must remain unchanged.
         */
        $this->assertDatabaseHas('quotes', [
            'id' => $quote->id,
            'status' => 'accepted',
            'total' => '154.00',
        ]);

        /*
         * The invoice appears in the directory.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/invoices')
            ->assertOk()
            ->assertJsonPath(
                'invoices.data.0.invoice_number',
                $createResponse->json('invoice.invoice_number')
            )
            ->assertJsonPath(
                'invoices.data.0.patient.patient_number',
                $patient->patient_number
            );

        /*
         * The invoice detail is available.
         */
        $this->actingAs($context['user'])
            ->getJson("/api/invoices/{$invoiceId}")
            ->assertOk()
            ->assertJsonPath('invoice.id', $invoiceId)
            ->assertJsonPath(
                'invoice.notes',
                'Fattura dimostrativa.'
            )
            ->assertJsonCount(1, 'invoice.items');

        /*
         * Update the draft header without changing financial snapshots.
         */
        $updatedDueDate = now()->addDays(45)->toDateString();

        $this->actingAs($context['user'])
            ->putJson(
                "/api/invoices/{$invoiceId}",
                [
                    'issue_date' => now()->toDateString(),
                    'due_date' => $updatedDueDate,
                    'notes' => 'Fattura aggiornata.',
                ]
            )
            ->assertOk()
            ->assertJsonPath('invoice.status', 'draft')
            ->assertJsonPath('invoice.notes', 'Fattura aggiornata.')
            ->assertJsonPath('invoice.total', '154.00');

        $updatedInvoice = Invoice::findOrFail($invoiceId);

        $this->assertSame(
            $updatedDueDate,
            $updatedInvoice->due_date?->toDateString()
        );

$this->assertSame(
    'Fattura aggiornata.',
    $updatedInvoice->notes
);

$this->assertSame(
    '154.00',
    $updatedInvoice->total
);

        /*
         * Issue the invoice.
         */
        $this->actingAs($context['user'])
            ->postJson("/api/invoices/{$invoiceId}/issue")
            ->assertOk()
            ->assertJsonPath('invoice.status', 'issued');

        $issuedInvoice = Invoice::findOrFail($invoiceId);

        $this->assertNotNull($issuedInvoice->issued_at);

        $this->assertDatabaseHas('invoices', [
            'id' => $invoiceId,
            'status' => 'issued',
        ]);

        /*
         * An issued invoice can no longer be updated or issued again.
         */
        $this->actingAs($context['user'])
            ->putJson(
                "/api/invoices/{$invoiceId}",
                ['notes' => 'Modifica non consentita.']
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('status');

        $this->actingAs($context['user'])
            ->postJson("/api/invoices/{$invoiceId}/issue")
            ->assertUnprocessable()
            ->assertJsonValidationErrors('status');

        $this->assertDatabaseHas('invoices', [
            'id' => $invoiceId,
            'status' => 'issued',
            'notes' => 'Fattura aggiornata.',
        ]);
    }

    public function test_only_accepted_quotes_without_an_existing_invoice_can_be_used(): void
    {
        $context = $this->createContext(
            'InvoiceQuoteEligibility',
            $this->invoicePermissions()
        );

        $patient = $this->createPatient(
            $context,
            'ELIGIBILITY'
        );

        $draftQuote = $this->createQuote(
            $context,
            $patient,
            'DRAFT-QUOTE',
            'draft'
        );

        $acceptedQuote = $this->createQuote(
            $context,
            $patient,
            'ACCEPTED-QUOTE'
        );

        /*
         * A draft quote cannot be invoiced.
         */
        $this->actingAs($context['user'])
            ->postJson(
                '/api/invoices',
                $this->createInvoicePayload($draftQuote)
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('quote_id');

        /*
         * Create the invoice for the accepted quote.
         */
        $response = $this->actingAs($context['user'])
            ->postJson(
                '/api/invoices',
                $this->createInvoicePayload($acceptedQuote)
            );

        $response->assertCreated();

        $invoiceId = (int) $response->json('invoice.id');

        /*
         * A second invoice from the same quote must be rejected.
         */
        $this->actingAs($context['user'])
            ->postJson(
                '/api/invoices',
                $this->createInvoicePayload($acceptedQuote)
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('quote_id');

        /*
         * Even a soft-deleted invoice must prevent duplicate billing.
         */
        Invoice::findOrFail($invoiceId)->delete();

        $this->actingAs($context['user'])
            ->getJson('/api/invoices/options')
            ->assertOk()
            ->assertJsonMissing([
                'quote_number' => $acceptedQuote->quote_number,
            ]);

        $this->actingAs($context['user'])
            ->postJson(
                '/api/invoices',
                $this->createInvoicePayload($acceptedQuote)
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('quote_id');

        $this->assertSame(
            1,
            Invoice::withTrashed()
                ->where('tenant_id', $context['tenant']->id)
                ->where('quote_id', $acceptedQuote->id)
                ->count()
        );
    }

    public function test_invoice_can_be_voided_with_reason_but_not_when_payment_history_exists(): void
    {
        $context = $this->createContext(
            'InvoiceVoid',
            $this->invoicePermissions()
        );

        $patient = $this->createPatient(
            $context,
            'VOID'
        );

        /*
         * A draft invoice can be voided with a valid reason.
         */
        $firstQuote = $this->createQuote(
            $context,
            $patient,
            'VOID-DRAFT'
        );

        $firstResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/invoices',
                $this->createInvoicePayload($firstQuote)
            );

        $firstResponse->assertCreated();

        $firstInvoiceId = (int) $firstResponse->json('invoice.id');

        /*
         * A short reason is not accepted.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/invoices/{$firstInvoiceId}/void",
                ['reason' => 'No']
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('reason');

        $this->assertDatabaseHas('invoices', [
            'id' => $firstInvoiceId,
            'status' => 'draft',
        ]);

        /*
         * A valid reason voids the draft.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/invoices/{$firstInvoiceId}/void",
                [
                    'reason' => 'Errore nella creazione della fattura.',
                ]
            )
            ->assertOk()
            ->assertJsonPath('invoice.status', 'void')
            ->assertJsonPath(
                'invoice.void_reason',
                'Errore nella creazione della fattura.'
            );

        $voidedInvoice = Invoice::findOrFail($firstInvoiceId);

        $this->assertNotNull($voidedInvoice->voided_at);

        /*
         * Create and issue a second invoice, then record a payment.
         */
        $secondQuote = $this->createQuote(
            $context,
            $patient,
            'VOID-WITH-PAYMENT'
        );

        $secondResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/invoices',
                $this->createInvoicePayload($secondQuote)
            );

        $secondResponse->assertCreated();

        $secondInvoiceId = (int) $secondResponse->json('invoice.id');

        $this->actingAs($context['user'])
            ->postJson("/api/invoices/{$secondInvoiceId}/issue")
            ->assertOk();

        Payment::create([
            'tenant_id' => $context['tenant']->id,
            'invoice_id' => $secondInvoiceId,
            'payment_reference' => 'TEST-PAYMENT-001',
            'amount' => '50.00',
            'currency' => 'EUR',
            'method' => 'cash',
            'status' => 'pending',
            'paid_at' => null,
            'notes' => 'Pagamento dimostrativo in attesa.',
            'received_by' => $context['user']->id,
        ]);

        /*
         * Even a pending payment record prevents invoice voiding.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/invoices/{$secondInvoiceId}/void",
                [
                    'reason' => 'Annullamento non consentito.',
                ]
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('invoice');

        $this->assertDatabaseHas('invoices', [
            'id' => $secondInvoiceId,
            'status' => 'issued',
        ]);
    }

    public function test_invoice_dates_must_be_valid(): void
    {
        $context = $this->createContext(
            'InvoiceDates',
            $this->invoicePermissions()
        );

        $patient = $this->createPatient(
            $context,
            'DATES'
        );

        $quote = $this->createQuote(
            $context,
            $patient,
            'DATES'
        );

        $this->actingAs($context['user'])
            ->postJson('/api/invoices', [
                'quote_id' => $quote->id,
                'issue_date' => now()->toDateString(),
                'due_date' => now()->subDay()->toDateString(),
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('due_date');

        $this->assertDatabaseCount('invoices', 0);
        $this->assertDatabaseCount('invoice_items', 0);
    }

    public function test_invoice_operations_require_the_correct_permissions(): void
    {
        $context = $this->createContext(
            'InvoiceRestricted',
            [
                'invoices.view',
            ]
        );

        $patient = $this->createPatient(
            $context,
            'RESTRICTED'
        );

        $quote = $this->createQuote(
            $context,
            $patient,
            'RESTRICTED'
        );

        $invoice = $this->createInvoiceDirectly(
            $context,
            $patient,
            'RESTRICTED',
            $quote
        );

        /*
         * Read access is allowed.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/invoices')
            ->assertOk();

        $this->actingAs($context['user'])
            ->getJson("/api/invoices/{$invoice->id}")
            ->assertOk();

        /*
         * Creation requires invoices.create.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/invoices/options')
            ->assertForbidden();

        $this->actingAs($context['user'])
            ->postJson(
                '/api/invoices',
                $this->createInvoicePayload($quote)
            )
            ->assertForbidden();

        /*
         * Updating requires invoices.update.
         */
        $this->actingAs($context['user'])
            ->putJson(
                "/api/invoices/{$invoice->id}",
                ['notes' => 'Modifica non autorizzata.']
            )
            ->assertForbidden();

        /*
         * Issuing requires invoices.issue.
         */
        $this->actingAs($context['user'])
            ->postJson("/api/invoices/{$invoice->id}/issue")
            ->assertForbidden();

        /*
         * Voiding requires invoices.void.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/invoices/{$invoice->id}/void",
                ['reason' => 'Annullamento non autorizzato.']
            )
            ->assertForbidden();

        $this->assertDatabaseHas('invoices', [
            'id' => $invoice->id,
            'status' => 'draft',
        ]);

        $this->assertDatabaseCount('invoices', 1);
    }

    public function test_accountant_can_access_invoice_options_without_patients_view_permission(): void
    {
        $context = $this->createContext(
            'InvoiceAccountant',
            $this->invoicePermissions(),
            'accountant'
        );

        $patient = $this->createPatient(
            $context,
            'ACCOUNTANT'
        );

        $quote = $this->createQuote(
            $context,
            $patient,
            'ACCOUNTANT'
        );

        $patientPermission = Permission::firstOrCreate(
            ['slug' => 'patients.view'],
            [
                'name' => 'Visualizzare pazienti',
                'scope' => 'tenant',
                'description' => 'Patient CRM permission.',
            ]
        );

        /*
         * Accountant must not receive general patient directory access.
         */
        $this->assertDatabaseMissing('role_permissions', [
            'role_id' => $context['role']->id,
            'permission_id' => $patientPermission->id,
        ]);

        /*
         * The dedicated invoice options endpoint provides only
         * the minimum patient information required.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/invoices/options')
            ->assertOk()
            ->assertJsonPath('options.currency', 'EUR')
            ->assertJsonPath(
                'options.quotes.0.quote_number',
                $quote->quote_number
            )
            ->assertJsonPath(
                'options.quotes.0.patient.patient_number',
                $patient->patient_number
            )
            ->assertJsonMissingPath(
                'options.quotes.0.patient.email'
            );
    }

    public function test_invoices_are_isolated_by_tenant(): void
    {
        $context = $this->createContext(
            'InvoiceIsolation',
            $this->invoicePermissions()
        );

        $localPatient = $this->createPatient(
            $context,
            'LOCAL'
        );

        $localQuote = $this->createQuote(
            $context,
            $localPatient,
            'LOCAL'
        );

        /*
         * Create one local invoice through the API.
         */
        $localResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/invoices',
                $this->createInvoicePayload($localQuote)
            );

        $localResponse->assertCreated();

        /*
         * Create a separate tenant with its own patient and quote.
         */
        $otherTenant = Tenant::create([
            'name' => 'Foreign Invoice Studio',
            'slug' => 'foreign-invoice-studio',
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $otherPatient = Patient::create([
            'tenant_id' => $otherTenant->id,
            'patient_number' => 'INV-FOREIGN',
            'first_name' => 'Foreign',
            'last_name' => 'Patient',
            'is_active' => true,
        ]);

        $otherQuote = Quote::create([
            'tenant_id' => $otherTenant->id,
            'patient_id' => $otherPatient->id,
            'quote_number' => 'PREV-' . now()->format('Y') . '-FOREIGN',
            'status' => 'accepted',
            'issue_date' => now()->toDateString(),
            'valid_until' => now()->addDays(30)->toDateString(),
            'subtotal' => '150.00',
            'discount_total' => '10.00',
            'tax_total' => '14.00',
            'total' => '154.00',
            'notes' => null,
            'created_by' => null,
        ]);

        QuoteItem::create([
            'tenant_id' => $otherTenant->id,
            'quote_id' => $otherQuote->id,
            'treatment_id' => null,
            'description' => 'Prestazione altro studio',
            'quantity' => 2,
            'unit_price' => '75.00',
            'discount_amount' => '10.00',
            'tax_rate' => '10.00',
            'line_total' => '154.00',
            'position' => 1,
        ]);

        $foreignInvoice = Invoice::create([
            'tenant_id' => $otherTenant->id,
            'patient_id' => $otherPatient->id,
            'quote_id' => $otherQuote->id,
            'invoice_number' => 'FATT-' . now()->format('Y') . '-FOREIGN',
            'status' => 'draft',
            'issue_date' => now()->toDateString(),
            'due_date' => now()->addDays(30)->toDateString(),
            'currency' => 'EUR',
            'subtotal' => '150.00',
            'discount_total' => '10.00',
            'tax_total' => '14.00',
            'total' => '154.00',
            'amount_paid' => '0.00',
            'notes' => null,
            'created_by' => null,
        ]);

        /*
         * The local directory must not expose the foreign invoice.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/invoices')
            ->assertOk()
            ->assertJsonMissing([
                'invoice_number' => $foreignInvoice->invoice_number,
            ]);

        /*
         * Invoice options must not expose the foreign quote or patient.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/invoices/options')
            ->assertOk()
            ->assertJsonMissing([
                'quote_number' => $otherQuote->quote_number,
            ])
            ->assertJsonMissing([
                'patient_number' => 'INV-FOREIGN',
            ]);

        /*
         * Direct access to a foreign invoice is denied.
         */
        $this->actingAs($context['user'])
            ->getJson("/api/invoices/{$foreignInvoice->id}")
            ->assertNotFound();

        $this->actingAs($context['user'])
            ->putJson(
                "/api/invoices/{$foreignInvoice->id}",
                ['notes' => 'Tentativo di modifica.']
            )
            ->assertNotFound();

        $this->actingAs($context['user'])
            ->postJson("/api/invoices/{$foreignInvoice->id}/issue")
            ->assertNotFound();

        $this->actingAs($context['user'])
            ->patchJson(
                "/api/invoices/{$foreignInvoice->id}/void",
                ['reason' => 'Tentativo di annullamento.']
            )
            ->assertNotFound();

        /*
         * A foreign quote cannot be used to create a local invoice.
         */
        $this->actingAs($context['user'])
            ->postJson('/api/invoices', [
                'quote_id' => $otherQuote->id,
                'issue_date' => now()->toDateString(),
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('quote_id');

        $this->assertDatabaseHas('invoices', [
            'id' => $foreignInvoice->id,
            'tenant_id' => $otherTenant->id,
            'status' => 'draft',
        ]);

        $this->assertDatabaseCount('invoices', 2);
    }

    public function test_invoice_numbers_are_sequential_within_the_tenant(): void
    {
        $context = $this->createContext(
            'InvoiceNumbers',
            $this->invoicePermissions()
        );

        $patient = $this->createPatient(
            $context,
            'NUMBERS'
        );

        $firstQuote = $this->createQuote(
            $context,
            $patient,
            'NUMBER-FIRST'
        );

        $secondQuote = $this->createQuote(
            $context,
            $patient,
            'NUMBER-SECOND'
        );

        $firstResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/invoices',
                $this->createInvoicePayload($firstQuote)
            );

        $firstResponse->assertCreated()
            ->assertJsonPath(
                'invoice.invoice_number',
                'FATT-' . now()->format('Y') . '-000001'
            );

        $secondResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/invoices',
                $this->createInvoicePayload($secondQuote)
            );

        $secondResponse->assertCreated()
            ->assertJsonPath(
                'invoice.invoice_number',
                'FATT-' . now()->format('Y') . '-000002'
            );

        $this->assertDatabaseCount('invoices', 2);
    }
}