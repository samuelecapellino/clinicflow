<?php

namespace Tests\Feature;

use App\Models\Invoice;
use App\Models\Patient;
use App\Models\Payment;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PaymentApiTest extends TestCase
{
    use RefreshDatabase;

    private function paymentPermissions(): array
    {
        return [
            'payments.view',
            'payments.create',
            'payments.status.update',
            'payments.refunds.create',
            'payments.refunds.status.update',
        ];
    }

    private function createContext(
        string $suffix,
        array $permissions,
        string $roleSlug = 'owner'
    ): array {
        $tenant = Tenant::create([
            'name' => 'Payment Studio '.$suffix,
            'slug' => 'payment-studio-'.strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => ucfirst($roleSlug).' '.$suffix,
            'slug' => $roleSlug,
            'scope' => 'tenant',
            'description' => 'Payment API test role.',
        ]);

        $user = User::create([
            'name' => 'User '.$suffix,
            'email' => strtolower($suffix).'@payment-test.example',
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
                    'description' => 'Payment API test permission.',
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
            'patient_number' => 'PAY-'.strtoupper(
                substr(sha1($suffix), 0, 10)
            ),
            'first_name' => 'Mario',
            'last_name' => 'Rossi '.$suffix,
            'is_active' => true,
        ]);
    }

    private function createInvoice(
        array $context,
        string $suffix,
        array $overrides = []
    ): Invoice {
        $patient = $this->createPatient(
            $context,
            $suffix
        );

        return Invoice::create([
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'quote_id' => null,
            'invoice_number' => 'FATT-'.now()->format('Y').'-'
                .strtoupper(substr(sha1($suffix), 0, 8)),
            'status' => 'issued',
            'issue_date' => now()->toDateString(),
            'due_date' => now()->addDays(30)->toDateString(),
            'currency' => 'EUR',
            'subtotal' => '150.00',
            'discount_total' => '10.00',
            'tax_total' => '14.00',
            'total' => '154.00',
            'amount_paid' => '0.00',
            'notes' => null,
            'issued_at' => now(),
            'voided_at' => null,
            'void_reason' => null,
            'created_by' => $context['user']->id,
            ...$overrides,
        ]);
    }

    private function paymentPayload(
        Invoice $invoice,
        string $amount,
        string $status = 'completed'
    ): array {
        return [
            'invoice_id' => $invoice->id,
            'amount' => $amount,
            'method' => 'card',
            'status' => $status,
            'payment_reference' => 'PAY-'.strtoupper(
                substr(sha1(uniqid('', true)), 0, 10)
            ),
            'paid_at' => now()->toIso8601String(),
            'notes' => 'Pagamento dimostrativo.',
        ];
    }

    /**
     * Create another active tenant member with a specific permission.
     */
    private function createNotificationRecipient(
        array $context,
        string $suffix,
        string $permissionSlug = 'payments.view'
    ): User {
        $slug = strtolower(
            preg_replace('/[^a-z0-9]+/i', '-', $suffix) ?? $suffix
        );

        $role = Role::create([
            'name' => 'Payment Notification Reader '.$suffix,
            'slug' => 'payment-notification-reader-'.$slug,
            'scope' => 'tenant',
            'description' => 'Payment notification integration test role.',
        ]);

        $user = User::create([
            'name' => 'Payment Notification Reader '.$suffix,
            'email' => $slug.'@payment-test.example',
            'password' => 'ClinicFlow-Test-2027!',
        ]);

        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();

        TenantUser::create([
            'tenant_id' => $context['tenant']->id,
            'user_id' => $user->id,
            'role_id' => $role->id,
            'status' => 'active',
            'joined_at' => now(),
        ]);

        $permission = Permission::firstOrCreate(
            ['slug' => $permissionSlug],
            [
                'name' => $permissionSlug,
                'scope' => 'tenant',
                'description' => 'Payment notification integration permission.',
            ]
        );

        DB::table('role_permissions')->insertOrIgnore([
            'role_id' => $role->id,
            'permission_id' => $permission->id,
            'created_at' => now(),
        ]);

        return $user;
    }

    /*
    |--------------------------------------------------------------------------
    | Notification integration tests
    |--------------------------------------------------------------------------
    */

    public function test_payment_creation_notifies_other_finance_members(): void
    {
        $context = $this->createContext(
            'PaymentNotification',
            $this->paymentPermissions()
        );

        $invoice = $this->createInvoice(
            $context,
            'PAYMENT-NOTIFICATION'
        );

        $recipient = $this->createNotificationRecipient(
            $context,
            'PaymentCreateRecipient'
        );

        $response = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($invoice, '100.00')
            );

        $response->assertCreated();

        $paymentId = (int) $response->json('payment.id');

        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $recipient->id,
            'type' => 'payment',
            'event_key' => 'payment:'.$paymentId.':created',
        ]);

        $this->assertDatabaseMissing('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event_key' => 'payment:'.$paymentId.':created',
        ]);

        $this->assertDatabaseCount('notifications', 1);
    }

    public function test_payment_status_update_notifies_other_finance_members(): void
    {
        $context = $this->createContext(
            'PaymentStatusNotification',
            $this->paymentPermissions()
        );

        $invoice = $this->createInvoice(
            $context,
            'PAYMENT-STATUS-NOTIFICATION'
        );

        $paymentResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload(
                    $invoice,
                    '100.00',
                    'pending'
                )
            );

        $paymentResponse->assertCreated();

        $paymentId = (int) $paymentResponse->json('payment.id');

        // Add the recipient after payment creation to isolate the status event.
        $recipient = $this->createNotificationRecipient(
            $context,
            'PaymentStatusRecipient'
        );

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/payments/'.$paymentId.'/status',
                ['status' => 'completed']
            )
            ->assertOk()
            ->assertJsonPath('payment.status', 'completed');

        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $recipient->id,
            'type' => 'payment',
            'event_key' => 'payment:'.$paymentId.':status:completed',
        ]);

        $this->assertDatabaseMissing('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event_key' => 'payment:'.$paymentId.':status:completed',
        ]);

        $this->assertDatabaseCount('notifications', 1);
    }

    public function test_refund_creation_notifies_other_finance_members(): void
    {
        $context = $this->createContext(
            'RefundNotification',
            $this->paymentPermissions()
        );

        $invoice = $this->createInvoice(
            $context,
            'REFUND-NOTIFICATION'
        );

        $paymentResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($invoice, '154.00')
            );

        $paymentResponse->assertCreated();

        $paymentId = (int) $paymentResponse->json('payment.id');

        $recipient = $this->createNotificationRecipient(
            $context,
            'RefundCreateRecipient'
        );

        $refundResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments/'.$paymentId.'/refunds',
                [
                    'amount' => '40.00',
                    'method' => 'card',
                    'status' => 'completed',
                    'reason' => 'Rimborso di test.',
                ]
            );

        $refundResponse->assertCreated();

        $refundId = (int) $refundResponse->json(
            'payment.refunds.0.id'
        );

        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $recipient->id,
            'type' => 'refund',
            'event_key' => 'refund:'.$refundId.':created',
        ]);

        $this->assertDatabaseMissing('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event_key' => 'refund:'.$refundId.':created',
        ]);

        $this->assertDatabaseCount('notifications', 1);
    }

    public function test_refund_status_update_notifies_other_finance_members(): void
    {
        $context = $this->createContext(
            'RefundStatusNotification',
            $this->paymentPermissions()
        );

        $invoice = $this->createInvoice(
            $context,
            'REFUND-STATUS-NOTIFICATION'
        );

        $paymentResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($invoice, '154.00')
            );

        $paymentResponse->assertCreated();

        $paymentId = (int) $paymentResponse->json('payment.id');

        // Create the refund before adding the recipient.
        $refundResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments/'.$paymentId.'/refunds',
                [
                    'amount' => '40.00',
                    'status' => 'pending',
                    'reason' => 'Rimborso in attesa di test.',
                ]
            );

        $refundResponse->assertCreated();

        $refundId = (int) $refundResponse->json(
            'payment.refunds.0.id'
        );

        $recipient = $this->createNotificationRecipient(
            $context,
            'RefundStatusRecipient'
        );

        $this->actingAs($context['user'])
            ->patchJson(
                '/api/payments/'.$paymentId.'/refunds/'.$refundId.'/status',
                ['status' => 'failed']
            )
            ->assertOk();

        $this->assertDatabaseHas('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $recipient->id,
            'type' => 'refund',
            'event_key' => 'refund:'.$refundId.':status:failed',
        ]);

        $this->assertDatabaseMissing('notifications', [
            'tenant_id' => $context['tenant']->id,
            'user_id' => $context['user']->id,
            'event_key' => 'refund:'.$refundId.':status:failed',
        ]);

        $this->assertDatabaseCount('notifications', 1);
    }

    /*
    |--------------------------------------------------------------------------
    | Existing payment tests
    |--------------------------------------------------------------------------
    */

    public function test_completed_payments_update_invoice_balance_and_prevent_overpayment(): void
    {
        $context = $this->createContext(
            'PaymentLifecycle',
            $this->paymentPermissions()
        );

        $invoice = $this->createInvoice(
            $context,
            'PAYMENT-LIFECYCLE'
        );

        /*
         * Register the first completed partial payment.
         */
        $firstResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($invoice, '100.00')
            );

        $firstResponse->assertCreated()
            ->assertJsonPath('payment.status', 'completed')
            ->assertJsonPath('payment.amount', '100.00')
            ->assertJsonPath('payment.amount_net', '100.00')
            ->assertJsonPath('payment.invoice.amount_paid', '100.00')
            ->assertJsonPath(
                'payment.invoice.status',
                'partially_paid'
            );

        $firstPaymentId = (int) $firstResponse->json('payment.id');

        $this->assertDatabaseHas('payments', [
            'id' => $firstPaymentId,
            'tenant_id' => $context['tenant']->id,
            'invoice_id' => $invoice->id,
            'amount' => '100.00',
            'status' => 'completed',
        ]);

        $this->assertDatabaseHas('invoices', [
            'id' => $invoice->id,
            'amount_paid' => '100.00',
            'status' => 'partially_paid',
        ]);

        /*
         * An amount exceeding the remaining balance is rejected.
         */
        $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($invoice, '54.01')
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('amount');

        /*
         * The exact remaining balance can be collected.
         */
        $secondResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($invoice, '54.00')
            );

        $secondResponse->assertCreated()
            ->assertJsonPath('payment.amount_net', '54.00')
            ->assertJsonPath('payment.invoice.amount_paid', '154.00')
            ->assertJsonPath('payment.invoice.status', 'paid');

        $this->assertDatabaseHas('invoices', [
            'id' => $invoice->id,
            'amount_paid' => '154.00',
            'status' => 'paid',
        ]);
    }

    public function test_pending_payments_reserve_balance_until_completed(): void
    {
        $context = $this->createContext(
            'PendingPayment',
            $this->paymentPermissions()
        );

        $invoice = $this->createInvoice(
            $context,
            'PENDING-PAYMENT'
        );

        /*
         * A pending payment reserves 100.00 without
         * increasing the collected amount.
         */
        $response = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload(
                    $invoice,
                    '100.00',
                    'pending'
                )
            );

        $response->assertCreated()
            ->assertJsonPath('payment.status', 'pending')
            ->assertJsonPath('payment.amount_net', '0.00')
            ->assertJsonPath('payment.invoice.amount_paid', '0.00');

        $paymentId = (int) $response->json('payment.id');

        /*
         * Only 54.00 remains available because 100.00
         * is temporarily reserved.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/payments/invoice-options')
            ->assertOk()
            ->assertJsonPath(
                'options.invoices.0.amount_available',
                '54.00'
            );

        /*
         * A second payment cannot use the reserved amount.
         */
        $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($invoice, '55.00')
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('amount');

        /*
         * Completing the pending payment updates the invoice.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                '/api/payments/'.$paymentId.'/status',
                ['status' => 'completed']
            )
            ->assertOk()
            ->assertJsonPath('payment.status', 'completed')
            ->assertJsonPath('payment.invoice.amount_paid', '100.00')
            ->assertJsonPath(
                'payment.invoice.status',
                'partially_paid'
            );

        $this->assertDatabaseHas('invoices', [
            'id' => $invoice->id,
            'amount_paid' => '100.00',
            'status' => 'partially_paid',
        ]);

        /*
         * The remaining 54.00 can now be collected.
         */
        $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($invoice, '54.00')
            )
            ->assertCreated()
            ->assertJsonPath('payment.invoice.status', 'paid');
    }

    public function test_failed_pending_payment_releases_reserved_balance(): void
    {
        $context = $this->createContext(
            'FailedPayment',
            $this->paymentPermissions()
        );

        $invoice = $this->createInvoice(
            $context,
            'FAILED-PAYMENT'
        );

        $response = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload(
                    $invoice,
                    '154.00',
                    'pending'
                )
            );

        $response->assertCreated();

        $paymentId = (int) $response->json('payment.id');

        /*
         * The full amount is reserved while pending.
         * No further balance is available.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/payments/invoice-options')
            ->assertOk()
            ->assertJsonCount(0, 'options.invoices');

        /*
         * Marking the payment as failed releases the reservation.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                '/api/payments/'.$paymentId.'/status',
                ['status' => 'failed']
            )
            ->assertOk()
            ->assertJsonPath('payment.status', 'failed')
            ->assertJsonPath('payment.invoice.amount_paid', '0.00');

        $this->assertDatabaseHas('invoices', [
            'id' => $invoice->id,
            'amount_paid' => '0.00',
            'status' => 'issued',
        ]);

        $this->actingAs($context['user'])
            ->getJson('/api/payments/invoice-options')
            ->assertOk()
            ->assertJsonPath(
                'options.invoices.0.amount_available',
                '154.00'
            );
    }

    public function test_partial_and_full_refunds_update_payment_and_invoice_balances(): void
    {
        $context = $this->createContext(
            'PaymentRefunds',
            $this->paymentPermissions()
        );

        $invoice = $this->createInvoice(
            $context,
            'PAYMENT-REFUNDS'
        );

        $paymentResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($invoice, '154.00')
            );

        $paymentResponse->assertCreated()
            ->assertJsonPath('payment.invoice.status', 'paid');

        $paymentId = (int) $paymentResponse->json('payment.id');

        /*
         * Register a completed partial refund of 40.00.
         */
        $firstRefundResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments/'.$paymentId.'/refunds',
                [
                    'amount' => '40.00',
                    'method' => 'card',
                    'status' => 'completed',
                    'refund_reference' => 'REFUND-001',
                    'reason' => 'Rimborso parziale dimostrativo.',
                ]
            );

        $firstRefundResponse->assertCreated()
            ->assertJsonPath(
                'payment.status',
                'partially_refunded'
            )
            ->assertJsonPath(
                'payment.amount_refunded',
                '40.00'
            )
            ->assertJsonPath(
                'payment.amount_net',
                '114.00'
            )
            ->assertJsonPath(
                'payment.amount_refundable',
                '114.00'
            )
            ->assertJsonPath(
                'payment.invoice.amount_paid',
                '114.00'
            )
            ->assertJsonPath(
                'payment.invoice.status',
                'partially_paid'
            )
            ->assertJsonCount(1, 'payment.refunds');

        $refundId = (int) $firstRefundResponse->json(
            'payment.refunds.0.id'
        );

        $this->assertDatabaseHas('payment_refunds', [
            'id' => $refundId,
            'tenant_id' => $context['tenant']->id,
            'payment_id' => $paymentId,
            'amount' => '40.00',
            'status' => 'completed',
            'refund_reference' => 'REFUND-001',
        ]);

        $this->assertDatabaseHas('invoices', [
            'id' => $invoice->id,
            'amount_paid' => '114.00',
            'status' => 'partially_paid',
        ]);

        /*
         * Refund the remaining 114.00.
         */
        $secondRefundResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments/'.$paymentId.'/refunds',
                [
                    'amount' => '114.00',
                    'status' => 'completed',
                    'reason' => 'Rimborso del saldo rimanente.',
                ]
            );

        $secondRefundResponse->assertCreated()
            ->assertJsonPath('payment.status', 'refunded')
            ->assertJsonPath(
                'payment.amount_refunded',
                '154.00'
            )
            ->assertJsonPath('payment.amount_net', '0.00')
            ->assertJsonPath('payment.amount_refundable', '0.00')
            ->assertJsonPath(
                'payment.invoice.amount_paid',
                '0.00'
            )
            ->assertJsonPath(
                'payment.invoice.status',
                'issued'
            )
            ->assertJsonCount(2, 'payment.refunds');

        $this->assertDatabaseHas('invoices', [
            'id' => $invoice->id,
            'amount_paid' => '0.00',
            'status' => 'issued',
        ]);

        $this->assertDatabaseHas('payments', [
            'id' => $paymentId,
            'status' => 'refunded',
        ]);
    }

    public function test_pending_refunds_reserve_refundable_amount_and_failed_refunds_do_not_change_balance(): void
    {
        $context = $this->createContext(
            'PendingRefund',
            $this->paymentPermissions()
        );

        $invoice = $this->createInvoice(
            $context,
            'PENDING-REFUND'
        );

        $paymentResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($invoice, '154.00')
            );

        $paymentId = (int) $paymentResponse->json('payment.id');

        /*
         * A pending refund reserves 100.00 but does not
         * reduce the amount collected.
         */
        $refundResponse = $this->actingAs($context['user'])
            ->postJson(
                '/api/payments/'.$paymentId.'/refunds',
                [
                    'amount' => '100.00',
                    'status' => 'pending',
                    'reason' => 'Rimborso in attesa di conferma.',
                ]
            );

        $refundResponse->assertCreated()
            ->assertJsonPath('payment.status', 'completed')
            ->assertJsonPath(
                'payment.amount_net',
                '154.00'
            )
            ->assertJsonPath(
                'payment.amount_refundable',
                '54.00'
            )
            ->assertJsonPath(
                'payment.invoice.amount_paid',
                '154.00'
            );

        $refundId = (int) $refundResponse->json(
            'payment.refunds.0.id'
        );

        /*
         * The same reserved amount cannot be refunded twice.
         */
        $this->actingAs($context['user'])
            ->postJson(
                '/api/payments/'.$paymentId.'/refunds',
                [
                    'amount' => '55.00',
                    'reason' => 'Second refund not available.',
                ]
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('amount');

        /*
         * A failed refund does not reduce the collected amount.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                '/api/payments/'.$paymentId.'/refunds/'.$refundId.'/status',
                ['status' => 'failed']
            )
            ->assertOk()
            ->assertJsonPath('payment.status', 'completed')
            ->assertJsonPath(
                'payment.amount_net',
                '154.00'
            )
            ->assertJsonPath(
                'payment.amount_refundable',
                '154.00'
            )
            ->assertJsonPath(
                'payment.invoice.amount_paid',
                '154.00'
            );

        $this->assertDatabaseHas('payment_refunds', [
            'id' => $refundId,
            'status' => 'failed',
        ]);

        $this->assertDatabaseHas('invoices', [
            'id' => $invoice->id,
            'amount_paid' => '154.00',
            'status' => 'paid',
        ]);
    }

    public function test_payments_are_tenant_scoped_and_require_specific_permissions(): void
    {
        $firstContext = $this->createContext(
            'PaymentTenantA',
            $this->paymentPermissions()
        );

        $secondContext = $this->createContext(
            'PaymentTenantB',
            ['payments.view'],
            'accountant'
        );

        $invoice = $this->createInvoice(
            $firstContext,
            'TENANT-A-INVOICE'
        );

        $paymentResponse = $this->actingAs($firstContext['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($invoice, '50.00')
            );

        $paymentResponse->assertCreated();

        $paymentId = (int) $paymentResponse->json('payment.id');

        /*
         * The second tenant can see its own empty directory,
         * but cannot access another tenant's payment.
         */
        $this->actingAs($secondContext['user'])
            ->getJson('/api/payments')
            ->assertOk()
            ->assertJsonCount(0, 'payments.data');

        $this->actingAs($secondContext['user'])
            ->getJson('/api/payments/'.$paymentId)
            ->assertNotFound();

        /*
         * View permission does not grant payment creation.
         */
        $this->actingAs($secondContext['user'])
            ->postJson(
                '/api/payments',
                [
                    'invoice_id' => $invoice->id,
                    'amount' => '10.00',
                    'method' => 'cash',
                ]
            )
            ->assertForbidden();
    }

    public function test_payments_cannot_be_registered_on_draft_or_void_invoices(): void
    {
        $context = $this->createContext(
            'UnpayableInvoices',
            $this->paymentPermissions()
        );

        $draftInvoice = $this->createInvoice(
            $context,
            'DRAFT-INVOICE',
            ['status' => 'draft']
        );

        $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($draftInvoice, '50.00')
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('invoice_id');

        $voidInvoice = $this->createInvoice(
            $context,
            'VOID-INVOICE',
            ['status' => 'void']
        );

        $this->actingAs($context['user'])
            ->postJson(
                '/api/payments',
                $this->paymentPayload($voidInvoice, '50.00')
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('invoice_id');

        $this->assertDatabaseCount('payments', 0);
    }
}
