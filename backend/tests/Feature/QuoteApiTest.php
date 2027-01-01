<?php

namespace Tests\Feature;

use App\Models\Patient;
use App\Models\Permission;
use App\Models\Quote;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\Treatment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class QuoteApiTest extends TestCase
{
    use RefreshDatabase;

    private function createContext(
        string $suffix,
        array $permissions,
        string $roleSlug = 'owner'
    ): array {
        $tenant = Tenant::create([
            'name' => 'Quote Studio ' . $suffix,
            'slug' => 'quote-studio-' . strtolower($suffix),
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $role = Role::create([
            'name' => ucfirst($roleSlug) . ' ' . $suffix,
            'slug' => $roleSlug,
            'scope' => 'tenant',
            'description' => 'Quote API test role.',
        ]);

        $user = User::create([
            'name' => 'User ' . $suffix,
            'email' => strtolower($suffix) . '@quote-test.example',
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
                    'description' => 'Quote API test permission.',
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

    private function quotePermissions(): array
    {
        return [
            'quotes.view',
            'quotes.create',
            'quotes.update',
            'quotes.status.update',
            'treatments.catalog.view',
        ];
    }

    private function createPatient(
        array $context,
        string $suffix
    ): Patient {
        return Patient::create([
            'tenant_id' => $context['tenant']->id,
            'patient_number' => 'QT-' . strtoupper($suffix),
            'first_name' => 'Mario',
            'last_name' => 'Rossi ' . $suffix,
            'is_active' => true,
        ]);
    }

    private function createTreatment(
        array $context,
        array $overrides = []
    ): Treatment {
        return Treatment::create([
            'tenant_id' => $context['tenant']->id,
            'code' => 'QUOTE-TRT-001',
            'name' => 'Otturazione composita',
            'description' => 'Prestazione dimostrativa.',
            'duration_minutes' => 45,
            'price' => 75.00,
            'is_active' => true,
            ...$overrides,
        ]);
    }

    private function createQuote(
        array $context,
        Patient $patient,
        array $overrides = []
    ): Quote {
        return Quote::create([
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'quote_number' => 'PREV-' . now()->format('Y') . '-900001',
            'status' => 'draft',
            'issue_date' => now()->toDateString(),
            'valid_until' => null,
            'subtotal' => '100.00',
            'discount_total' => '0.00',
            'tax_total' => '0.00',
            'total' => '100.00',
            'notes' => null,
            'created_by' => $context['user']->id,
            ...$overrides,
        ]);
    }

    private function manualQuotePayload(
        Patient $patient
    ): array {
        return [
            'patient_id' => $patient->id,
            'issue_date' => now()->toDateString(),
            'valid_until' => now()->addDays(30)->toDateString(),
            'notes' => 'Preventivo dimostrativo.',
            'items' => [
                [
                    'description' => 'Prestazione personalizzata',
                    'quantity' => 1,
                    'unit_price' => '50.00',
                    'discount_amount' => '0.00',
                    'tax_rate' => '0.00',
                ],
            ],
        ];
    }

    public function test_owner_can_create_list_show_update_and_accept_a_quote(): void
    {
        $context = $this->createContext(
            'QuoteLifecycle',
            $this->quotePermissions()
        );

        $patient = $this->createPatient(
            $context,
            'LIFECYCLE'
        );

        $treatment = $this->createTreatment($context);

        /*
         * Il form deve ricevere soltanto le opzioni
         * necessarie alla creazione del preventivo.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/quotes/options')
            ->assertOk()
            ->assertJsonPath(
                'options.patients.0.patient_number',
                $patient->patient_number
            )
            ->assertJsonFragment([
                'code' => 'QUOTE-TRT-001',
                'name' => 'Otturazione composita',
            ]);

        /*
         * La prestazione di catalogo vale 75 euro.
         * Il browser invia deliberatamente 1 euro:
         * il backend deve ignorare questo valore.
         *
         * Calcolo:
         * Catalogo: 75 x 2 = 150
         * Sconto catalogo: 10
         * Imponibile catalogo: 140
         * Imposta catalogo: 14
         * Totale catalogo: 154
         *
         * Riga manuale: 50
         *
         * Totale preventivo: 204
         */
        $payload = [
            'patient_id' => $patient->id,
            'issue_date' => now()->toDateString(),
            'valid_until' => now()->addDays(30)->toDateString(),
            'notes' => 'Preventivo per trattamenti dimostrativi.',
            'items' => [
                [
                    'treatment_id' => $treatment->id,
                    'quantity' => 2,
                    'unit_price' => '1.00',
                    'discount_amount' => '10.00',
                    'tax_rate' => '10.00',
                ],
                [
                    'description' => 'Prestazione personalizzata',
                    'quantity' => 1,
                    'unit_price' => '50.00',
                    'discount_amount' => '0.00',
                    'tax_rate' => '0.00',
                ],
            ],
        ];

        $createResponse = $this->actingAs($context['user'])
            ->postJson('/api/quotes', $payload);

        $createResponse->assertCreated()
            ->assertJsonPath('quote.status', 'draft')
            ->assertJsonPath('quote.subtotal', '200.00')
            ->assertJsonPath('quote.discount_total', '10.00')
            ->assertJsonPath('quote.tax_total', '14.00')
            ->assertJsonPath('quote.total', '204.00')
            ->assertJsonCount(2, 'quote.items')
            ->assertJsonPath(
                'quote.items.0.description',
                'Otturazione composita'
            )
            ->assertJsonPath(
                'quote.items.0.unit_price',
                '75.00'
            )
            ->assertJsonPath(
                'quote.items.0.line_total',
                '154.00'
            )
            ->assertJsonPath(
                'quote.items.1.unit_price',
                '50.00'
            );

        $quoteId = (int) $createResponse->json('quote.id');
        $quoteNumber = $createResponse->json('quote.quote_number');

        $this->assertSame(
            'PREV-' . now()->format('Y') . '-000001',
            $quoteNumber
        );

        $this->assertDatabaseHas('quotes', [
            'id' => $quoteId,
            'tenant_id' => $context['tenant']->id,
            'patient_id' => $patient->id,
            'quote_number' => $quoteNumber,
            'status' => 'draft',
            'subtotal' => '200.00',
            'discount_total' => '10.00',
            'tax_total' => '14.00',
            'total' => '204.00',
        ]);

        $this->assertDatabaseHas('quote_items', [
            'tenant_id' => $context['tenant']->id,
            'quote_id' => $quoteId,
            'treatment_id' => $treatment->id,
            'description' => 'Otturazione composita',
            'quantity' => 2,
            'unit_price' => '75.00',
            'discount_amount' => '10.00',
            'tax_rate' => '10.00',
            'line_total' => '154.00',
        ]);

        /*
         * Verifichiamo la directory.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/quotes')
            ->assertOk()
            ->assertJsonPath(
                'quotes.data.0.quote_number',
                $quoteNumber
            )
            ->assertJsonPath(
                'quotes.data.0.patient.patient_number',
                $patient->patient_number
            );

        /*
         * Verifichiamo il dettaglio.
         */
        $this->actingAs($context['user'])
            ->getJson("/api/quotes/{$quoteId}")
            ->assertOk()
            ->assertJsonPath('quote.id', $quoteId)
            ->assertJsonPath(
                'quote.notes',
                'Preventivo per trattamenti dimostrativi.'
            )
            ->assertJsonCount(2, 'quote.items');

        /*
         * Modifichiamo il preventivo mentre è ancora in bozza.
         */
        $updatePayload = [
            'patient_id' => $patient->id,
            'issue_date' => now()->toDateString(),
            'valid_until' => now()->addDays(20)->toDateString(),
            'notes' => 'Preventivo aggiornato.',
            'items' => [
                [
                    'treatment_id' => $treatment->id,
                    'quantity' => 1,
                    'discount_amount' => '5.00',
                    'tax_rate' => '10.00',
                ],
            ],
        ];

        $this->actingAs($context['user'])
            ->putJson(
                "/api/quotes/{$quoteId}",
                $updatePayload
            )
            ->assertOk()
            ->assertJsonPath('quote.subtotal', '75.00')
            ->assertJsonPath('quote.discount_total', '5.00')
            ->assertJsonPath('quote.tax_total', '7.00')
            ->assertJsonPath('quote.total', '77.00')
            ->assertJsonCount(1, 'quote.items');

        $this->assertDatabaseHas('quotes', [
            'id' => $quoteId,
            'notes' => 'Preventivo aggiornato.',
            'subtotal' => '75.00',
            'discount_total' => '5.00',
            'tax_total' => '7.00',
            'total' => '77.00',
        ]);

        $this->assertDatabaseCount('quote_items', 1);

        /*
         * Da bozza a inviato.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/quotes/{$quoteId}/status",
                ['status' => 'sent']
            )
            ->assertOk()
            ->assertJsonPath('quote.status', 'sent');

        /*
         * Da inviato ad accettato.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/quotes/{$quoteId}/status",
                ['status' => 'accepted']
            )
            ->assertOk()
            ->assertJsonPath('quote.status', 'accepted');

        /*
         * Un preventivo accettato non può più essere modificato.
         */
        $this->actingAs($context['user'])
            ->putJson(
                "/api/quotes/{$quoteId}",
                $updatePayload
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('status');

        /*
         * Uno stato terminale non può essere modificato nuovamente.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/quotes/{$quoteId}/status",
                ['status' => 'rejected']
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('status');

        $this->assertDatabaseHas('quotes', [
            'id' => $quoteId,
            'status' => 'accepted',
            'total' => '77.00',
        ]);
    }

    public function test_quote_status_cannot_expire_before_validity_date(): void
    {
        $context = $this->createContext(
            'QuoteExpiry',
            $this->quotePermissions()
        );

        $patient = $this->createPatient(
            $context,
            'EXPIRY'
        );

        $validUntil = now()->addDay()->toDateString();

        $payload = $this->manualQuotePayload($patient);

        $payload['valid_until'] = $validUntil;

        $createResponse = $this->actingAs($context['user'])
            ->postJson('/api/quotes', $payload);

        $createResponse->assertCreated();

        $quoteId = (int) $createResponse->json('quote.id');

        /*
         * Non è possibile passare direttamente da bozza a scaduto.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/quotes/{$quoteId}/status",
                ['status' => 'expired']
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('status');

        /*
         * Prima inviamo il preventivo.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/quotes/{$quoteId}/status",
                ['status' => 'sent']
            )
            ->assertOk()
            ->assertJsonPath('quote.status', 'sent');

        /*
         * Non deve essere possibile dichiararlo scaduto
         * prima della data di validità.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/quotes/{$quoteId}/status",
                ['status' => 'expired']
            )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('status');

        /*
         * Avanziamo il tempo oltre la data di validità.
         */
        $this->travelTo(now()->addDays(2));

        $this->actingAs($context['user'])
            ->patchJson(
                "/api/quotes/{$quoteId}/status",
                ['status' => 'expired']
            )
            ->assertOk()
            ->assertJsonPath('quote.status', 'expired');

        $this->assertDatabaseHas('quotes', [
            'id' => $quoteId,
            'status' => 'expired',
        ]);
    }

    public function test_manual_quote_items_require_description_and_price(): void
    {
        $context = $this->createContext(
            'QuoteManualValidation',
            $this->quotePermissions()
        );

        $patient = $this->createPatient(
            $context,
            'MANUAL'
        );

        /*
         * Manca la descrizione.
         */
        $this->actingAs($context['user'])
            ->postJson('/api/quotes', [
                'patient_id' => $patient->id,
                'issue_date' => now()->toDateString(),
                'items' => [
                    [
                        'quantity' => 1,
                        'unit_price' => '50.00',
                    ],
                ],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items.0.description');

        /*
         * Manca il prezzo.
         */
        $this->actingAs($context['user'])
            ->postJson('/api/quotes', [
                'patient_id' => $patient->id,
                'issue_date' => now()->toDateString(),
                'items' => [
                    [
                        'description' => 'Prestazione personalizzata',
                        'quantity' => 1,
                    ],
                ],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items.0.unit_price');

        $this->assertDatabaseCount('quotes', 0);
        $this->assertDatabaseCount('quote_items', 0);
    }

    public function test_discount_cannot_exceed_the_line_amount(): void
    {
        $context = $this->createContext(
            'QuoteDiscount',
            $this->quotePermissions()
        );

        $patient = $this->createPatient(
            $context,
            'DISCOUNT'
        );

        $payload = $this->manualQuotePayload($patient);

        $payload['items'][0]['discount_amount'] = '60.00';

        $this->actingAs($context['user'])
            ->postJson('/api/quotes', $payload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items.0.discount_amount');

        $this->assertDatabaseCount('quotes', 0);
        $this->assertDatabaseCount('quote_items', 0);
    }

    public function test_accountant_can_access_quote_options_without_patients_view_permission(): void
    {
        $context = $this->createContext(
            'QuoteAccountant',
            $this->quotePermissions(),
            'accountant'
        );

        $patient = $this->createPatient(
            $context,
            'ACCOUNTANT'
        );

        $treatment = $this->createTreatment($context);

        /*
         * L'accountant non riceve patients.view,
         * ma può ottenere le informazioni minime necessarie
         * per compilare un preventivo.
         */
        $this->assertDatabaseMissing('role_permissions', [
            'role_id' => $context['role']->id,
            'permission_id' => Permission::where(
                'slug',
                'patients.view'
            )->value('id'),
        ]);

        $this->actingAs($context['user'])
            ->getJson('/api/quotes/options')
            ->assertOk()
            ->assertJsonPath(
                'options.patients.0.patient_number',
                $patient->patient_number
            )
            ->assertJsonPath(
                'options.treatments.0.id',
                $treatment->id
            )
            ->assertJsonMissingPath(
                'options.patients.0.email'
            );
    }

    public function test_quote_operations_require_the_correct_permissions(): void
    {
        $context = $this->createContext(
            'QuoteRestricted',
            [
                'quotes.view',
            ]
        );

        $patient = $this->createPatient(
            $context,
            'RESTRICTED'
        );

        $quote = $this->createQuote(
            $context,
            $patient
        );

        /*
         * La lettura è autorizzata.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/quotes')
            ->assertOk();

        $this->actingAs($context['user'])
            ->getJson("/api/quotes/{$quote->id}")
            ->assertOk();

        /*
         * Le opzioni e la creazione richiedono quotes.create.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/quotes/options')
            ->assertForbidden();

        $this->actingAs($context['user'])
            ->postJson(
                '/api/quotes',
                $this->manualQuotePayload($patient)
            )
            ->assertForbidden();

        /*
         * La modifica richiede quotes.update.
         */
        $this->actingAs($context['user'])
            ->putJson(
                "/api/quotes/{$quote->id}",
                $this->manualQuotePayload($patient)
            )
            ->assertForbidden();

        /*
         * Il cambio di stato richiede quotes.status.update.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/quotes/{$quote->id}/status",
                ['status' => 'sent']
            )
            ->assertForbidden();

        $this->assertDatabaseHas('quotes', [
            'id' => $quote->id,
            'status' => 'draft',
        ]);

        $this->assertDatabaseCount('quotes', 1);
    }

    public function test_quotes_are_isolated_by_tenant(): void
    {
        $context = $this->createContext(
            'QuoteIsolation',
            $this->quotePermissions()
        );

        $patient = $this->createPatient(
            $context,
            'LOCAL'
        );

        $this->createTreatment($context);

        /*
         * Creiamo un altro studio e le sue risorse.
         */
        $otherTenant = Tenant::create([
            'name' => 'Foreign Quote Studio',
            'slug' => 'foreign-quote-studio',
            'status' => 'active',
            'timezone' => 'Europe/Madrid',
            'currency' => 'EUR',
        ]);

        $otherPatient = Patient::create([
            'tenant_id' => $otherTenant->id,
            'patient_number' => 'QT-FOREIGN',
            'first_name' => 'Foreign',
            'last_name' => 'Patient',
            'is_active' => true,
        ]);

        $otherTreatment = Treatment::create([
            'tenant_id' => $otherTenant->id,
            'code' => 'FOREIGN-QUOTE-001',
            'name' => 'Prestazione altro studio',
            'description' => null,
            'duration_minutes' => 30,
            'price' => 90.00,
            'is_active' => true,
        ]);

        $foreignQuote = Quote::create([
            'tenant_id' => $otherTenant->id,
            'patient_id' => $otherPatient->id,
            'quote_number' => 'PREV-' . now()->format('Y') . '-000001',
            'status' => 'draft',
            'issue_date' => now()->toDateString(),
            'valid_until' => null,
            'subtotal' => '90.00',
            'discount_total' => '0.00',
            'tax_total' => '0.00',
            'total' => '90.00',
            'notes' => null,
            'created_by' => $context['user']->id,
        ]);

        /*
         * L'elenco non deve esporre preventivi esterni.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/quotes')
            ->assertOk()
            ->assertJsonMissing([
                'quote_number' => $foreignQuote->quote_number,
            ]);

        /*
         * Anche le opzioni devono essere tenant-scoped.
         */
        $this->actingAs($context['user'])
            ->getJson('/api/quotes/options')
            ->assertOk()
            ->assertJsonMissing([
                'patient_number' => 'QT-FOREIGN',
            ])
            ->assertJsonMissing([
                'code' => 'FOREIGN-QUOTE-001',
            ]);

        /*
         * Non possiamo consultare il preventivo esterno.
         */
        $this->actingAs($context['user'])
            ->getJson("/api/quotes/{$foreignQuote->id}")
            ->assertNotFound();

        /*
         * Non possiamo modificare il preventivo esterno.
         */
        $this->actingAs($context['user'])
            ->putJson(
                "/api/quotes/{$foreignQuote->id}",
                $this->manualQuotePayload($patient)
            )
            ->assertNotFound();

        /*
         * Non possiamo cambiarne lo stato.
         */
        $this->actingAs($context['user'])
            ->patchJson(
                "/api/quotes/{$foreignQuote->id}/status",
                ['status' => 'cancelled']
            )
            ->assertNotFound();

        /*
         * Non possiamo creare un preventivo per un paziente
         * appartenente a un altro studio.
         */
        $this->actingAs($context['user'])
            ->postJson('/api/quotes', [
                ...$this->manualQuotePayload($patient),
                'patient_id' => $otherPatient->id,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('patient_id');

        /*
         * Non possiamo utilizzare un trattamento di un altro studio.
         */
        $this->actingAs($context['user'])
            ->postJson('/api/quotes', [
                'patient_id' => $patient->id,
                'issue_date' => now()->toDateString(),
                'items' => [
                    [
                        'treatment_id' => $otherTreatment->id,
                        'quantity' => 1,
                    ],
                ],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('items.0.treatment_id');

        $this->assertDatabaseCount('quotes', 1);

        $this->assertDatabaseHas('quotes', [
            'id' => $foreignQuote->id,
            'tenant_id' => $otherTenant->id,
            'quote_number' => $foreignQuote->quote_number,
        ]);
    }
}