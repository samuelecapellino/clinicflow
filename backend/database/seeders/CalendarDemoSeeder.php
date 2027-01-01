<?php

namespace Database\Seeders;

use App\Models\User;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class CalendarDemoSeeder extends Seeder
{
    /**
     * Create synthetic calendar data for the existing demo tenant.
     *
     * This seeder is intentionally independent from DatabaseSeeder.
     */
    public function run(): void
    {
        $tenantId = 1;

        $tenant = DB::table('tenants')
            ->where('id', $tenantId)
            ->where('status', 'active')
            ->first();

        if (
            ! $tenant
            || $tenant->name !== 'Studio Demo ClinicFlow'
        ) {
            throw new RuntimeException(
                'Il tenant demo atteso non esiste oppure non è attivo. Seeder interrotto.'
            );
        }

        $timezone = $tenant->timezone ?: config('app.timezone', 'UTC');

        $nowUtc = CarbonImmutable::now('UTC')->toDateTimeString();

        DB::transaction(function () use (
            $tenantId,
            $timezone,
            $nowUtc
        ): void {
            /*
             * 1. Resolve the dentist role.
             */
            $dentistRole = DB::table('roles')
                ->where('slug', 'dentist')
                ->where('scope', 'tenant')
                ->first();

            if (! $dentistRole) {
                throw new RuntimeException(
                    'Ruolo Dentist non trovato. Verifica prima RoleSeeder.'
                );
            }

            /*
             * 2. Create or reuse a synthetic professional account.
             *
             * The reserved .test domain is used exclusively for demo data.
             * The generated password is hashed by the User model.
             */
            $professionalUser = User::query()->firstOrCreate(
                [
                    'email' => 'calendar.demo.dentist@example.test',
                ],
                [
                    'name' => 'Andrea Bianchi',
                    'password' => Str::random(64),
                ]
            );

            /*
             * 3. Create or reactivate the tenant membership.
             */
            $membership = DB::table('tenant_users')
                ->where('tenant_id', $tenantId)
                ->where('user_id', $professionalUser->id)
                ->first();

            if ($membership) {
                DB::table('tenant_users')
                    ->where('id', $membership->id)
                    ->update([
                        'role_id' => $dentistRole->id,
                        'status' => 'active',
                        'updated_at' => $nowUtc,
                    ]);

                $membershipId = (int) $membership->id;
            } else {
                $membershipId = (int) DB::table('tenant_users')
                    ->insertGetId([
                        'tenant_id' => $tenantId,
                        'user_id' => $professionalUser->id,
                        'role_id' => $dentistRole->id,
                        'status' => 'active',
                        'joined_at' => $nowUtc,
                        'created_at' => $nowUtc,
                        'updated_at' => $nowUtc,
                    ]);
            }

            /*
             * 4. Create or update the professional profile.
             */
            DB::table('dentists')->updateOrInsert(
                [
                    'tenant_id' => $tenantId,
                    'tenant_user_id' => $membershipId,
                ],
                [
                    'professional_license_number' => 'DEMO-ODONTO-001',
                    'specialization' => 'Odontoiatria generale',
                    'biography' => 'Profilo professionale sintetico per dimostrazioni ClinicFlow.',
                    'calendar_color' => '#8B5CF6',
                    'is_active' => true,
                    'created_at' => $nowUtc,
                    'updated_at' => $nowUtc,
                ]
            );

            $dentistId = (int) DB::table('dentists')
                ->where('tenant_id', $tenantId)
                ->where('tenant_user_id', $membershipId)
                ->value('id');

            /*
             * 5. Create synthetic patients.
             */
            $patients = [
                [
                    'patient_number' => 'DEMO-P-001',
                    'first_name' => 'Luca',
                    'last_name' => 'Moretti',
                    'email' => 'luca.moretti@example.test',
                ],
                [
                    'patient_number' => 'DEMO-P-002',
                    'first_name' => 'Giulia',
                    'last_name' => 'Conti',
                    'email' => 'giulia.conti@example.test',
                ],
                [
                    'patient_number' => 'DEMO-P-003',
                    'first_name' => 'Marco',
                    'last_name' => 'Ferrari',
                    'email' => 'marco.ferrari@example.test',
                ],
            ];

            $patientIds = [];

            foreach ($patients as $patient) {
                DB::table('patients')->updateOrInsert(
                    [
                        'tenant_id' => $tenantId,
                        'patient_number' => $patient['patient_number'],
                    ],
                    [
                        'first_name' => $patient['first_name'],
                        'last_name' => $patient['last_name'],
                        'email' => $patient['email'],
                        'phone' => null,
                        'date_of_birth' => null,
                        'gender' => null,
                        'address' => null,
                        'city' => null,
                        'postal_code' => null,
                        'emergency_contact_name' => null,
                        'emergency_contact_phone' => null,
                        'is_active' => true,
                        'deleted_at' => null,
                        'created_at' => $nowUtc,
                        'updated_at' => $nowUtc,
                    ]
                );

                $patientIds[$patient['patient_number']] =
                    (int) DB::table('patients')
                        ->where('tenant_id', $tenantId)
                        ->where(
                            'patient_number',
                            $patient['patient_number']
                        )
                        ->value('id');
            }

            /*
             * 6. Create two operational rooms.
             */
            $rooms = [
                [
                    'code' => 'DEMO-SALA-01',
                    'name' => 'Sala Operativa 1',
                    'type' => 'Operativa',
                    'floor' => 'Piano terra',
                    'capacity' => 1,
                ],
                [
                    'code' => 'DEMO-SALA-02',
                    'name' => 'Sala Operativa 2',
                    'type' => 'Operativa',
                    'floor' => 'Piano terra',
                    'capacity' => 1,
                ],
            ];

            $roomIds = [];

            foreach ($rooms as $room) {
                DB::table('rooms')->updateOrInsert(
                    [
                        'tenant_id' => $tenantId,
                        'code' => $room['code'],
                    ],
                    [
                        'name' => $room['name'],
                        'type' => $room['type'],
                        'floor' => $room['floor'],
                        'description' => 'Risorsa dimostrativa ClinicFlow.',
                        'capacity' => $room['capacity'],
                        'is_active' => true,
                        'created_at' => $nowUtc,
                        'updated_at' => $nowUtc,
                    ]
                );

                $roomIds[$room['code']] =
                    (int) DB::table('rooms')
                        ->where('tenant_id', $tenantId)
                        ->where('code', $room['code'])
                        ->value('id');
            }

            /*
             * 7. Create four treatments.
             */
            $treatments = [
                [
                    'code' => 'DEMO-CONTROLLO',
                    'name' => 'Visita di controllo',
                    'duration_minutes' => 30,
                    'price' => 35.00,
                ],
                [
                    'code' => 'DEMO-IGIENE',
                    'name' => 'Igiene dentale',
                    'duration_minutes' => 45,
                    'price' => 75.00,
                ],
                [
                    'code' => 'DEMO-OTTURAZIONE',
                    'name' => 'Otturazione semplice',
                    'duration_minutes' => 60,
                    'price' => 110.00,
                ],
                [
                    'code' => 'DEMO-PRIMA-VISITA',
                    'name' => 'Prima visita odontoiatrica',
                    'duration_minutes' => 90,
                    'price' => 50.00,
                ],
            ];

            $treatmentData = [];

            foreach ($treatments as $treatment) {
                DB::table('treatments')->updateOrInsert(
                    [
                        'tenant_id' => $tenantId,
                        'code' => $treatment['code'],
                    ],
                    [
                        'name' => $treatment['name'],
                        'description' => 'Prestazione dimostrativa ClinicFlow.',
                        'duration_minutes' => $treatment['duration_minutes'],
                        'price' => $treatment['price'],
                        'is_active' => true,
                        'created_at' => $nowUtc,
                        'updated_at' => $nowUtc,
                    ]
                );

                $treatmentRow = DB::table('treatments')
                    ->where('tenant_id', $tenantId)
                    ->where('code', $treatment['code'])
                    ->first();

                $treatmentData[$treatment['code']] = [
                    'id' => (int) $treatmentRow->id,
                    'duration_minutes' => (int) $treatmentRow->duration_minutes,
                    'price' => (float) $treatmentRow->price,
                ];
            }

            /*
             * 8. Configure recurring availability Monday to Friday.
             *
             * MySQL/PHP day_of_week convention:
             * 0 = Sunday, 1 = Monday, ..., 6 = Saturday.
             */
            foreach ([1, 2, 3, 4, 5] as $dayOfWeek) {
                DB::table('dentist_availabilities')->updateOrInsert(
                    [
                        'tenant_id' => $tenantId,
                        'dentist_id' => $dentistId,
                        'day_of_week' => $dayOfWeek,
                        'start_time' => '09:00:00',
                    ],
                    [
                        'end_time' => '18:00:00',
                        'effective_from' => null,
                        'effective_until' => null,
                        'is_active' => true,
                        'created_at' => $nowUtc,
                        'updated_at' => $nowUtc,
                    ]
                );
            }

            /*
             * 9. Resolve an active owner to record who created the demo
             * appointments. The field is nullable if no owner is found.
             */
            $ownerUserId = DB::table('tenant_users as tu')
                ->join('roles as r', 'r.id', '=', 'tu.role_id')
                ->where('tu.tenant_id', $tenantId)
                ->where('tu.status', 'active')
                ->where('r.slug', 'owner')
                ->value('tu.user_id');

            $ownerUserId = $ownerUserId !== null
                ? (int) $ownerUserId
                : null;

            /*
             * 10. Create four appointments in the current studio week.
             *
             * The dates are calculated at execution time so the records
             * always fall inside the current calendar week.
             */
            $weekStart = CarbonImmutable::now($timezone)
                ->startOfWeek(Carbon::MONDAY)
                ->startOfDay();

            $sampleAppointments = [
                [
                    'day_offset' => 0,
                    'hour' => 10,
                    'minute' => 0,
                    'patient_number' => 'DEMO-P-001',
                    'room_code' => 'DEMO-SALA-01',
                    'treatment_code' => 'DEMO-CONTROLLO',
                    'title' => 'Controllo periodico',
                ],
                [
                    'day_offset' => 1,
                    'hour' => 11,
                    'minute' => 0,
                    'patient_number' => 'DEMO-P-002',
                    'room_code' => 'DEMO-SALA-02',
                    'treatment_code' => 'DEMO-IGIENE',
                    'title' => 'Seduta di igiene dentale',
                ],
                [
                    'day_offset' => 2,
                    'hour' => 15,
                    'minute' => 0,
                    'patient_number' => 'DEMO-P-003',
                    'room_code' => 'DEMO-SALA-01',
                    'treatment_code' => 'DEMO-OTTURAZIONE',
                    'title' => 'Trattamento conservativo',
                ],
                [
                    'day_offset' => 4,
                    'hour' => 9,
                    'minute' => 30,
                    'patient_number' => 'DEMO-P-001',
                    'room_code' => 'DEMO-SALA-02',
                    'treatment_code' => 'DEMO-PRIMA-VISITA',
                    'title' => 'Prima visita',
                ],
            ];

            foreach ($sampleAppointments as $sample) {
                $treatment = $treatmentData[$sample['treatment_code']];

                $startLocal = $weekStart
                    ->addDays($sample['day_offset'])
                    ->setTime($sample['hour'], $sample['minute']);

                $endLocal = $startLocal->addMinutes(
                    $treatment['duration_minutes']
                );

                $startUtc = $startLocal
                    ->utc()
                    ->toDateTimeString();

                $endUtc = $endLocal
                    ->utc()
                    ->toDateTimeString();

                $title = '[DEMO] ' . $sample['title'];

                $status = $endLocal->isPast()
                    ? 'completed'
                    : 'scheduled';

                DB::table('appointments')->updateOrInsert(
                    [
                        'tenant_id' => $tenantId,
                        'title' => $title,
                        'start_at' => $startUtc,
                    ],
                    [
                        'patient_id' => $patientIds[$sample['patient_number']],
                        'dentist_id' => $dentistId,
                        'room_id' => $roomIds[$sample['room_code']],
                        'end_at' => $endUtc,
                        'status' => $status,
                        'notes' => 'Appuntamento sintetico per testare il calendario ClinicFlow.',
                        'cancellation_reason' => null,
                        'created_by' => $ownerUserId,
                        'created_at' => $nowUtc,
                        'updated_at' => $nowUtc,
                    ]
                );

                $appointmentId = (int) DB::table('appointments')
                    ->where('tenant_id', $tenantId)
                    ->where('title', $title)
                    ->where('start_at', $startUtc)
                    ->value('id');

                /*
                 * 11. Store the treatment snapshot.
                 */
                DB::table('appointment_treatments')->updateOrInsert(
                    [
                        'appointment_id' => $appointmentId,
                        'treatment_id' => $treatment['id'],
                    ],
                    [
                        'tenant_id' => $tenantId,
                        'price' => $treatment['price'],
                        'duration_minutes' => $treatment['duration_minutes'],
                        'quantity' => 1,
                        'notes' => null,
                        'created_at' => $nowUtc,
                    ]
                );
            }
        });

        $this->command?->info(
            'CalendarDemoSeeder completato per Studio Demo ClinicFlow.'
        );

        $this->command?->info(
            'Creati/verificati: 1 professionista, 3 pazienti, 2 sale, 4 trattamenti e 4 appuntamenti.'
        );
    }
}
