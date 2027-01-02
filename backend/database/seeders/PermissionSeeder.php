<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class PermissionSeeder extends Seeder
{
    public function run(): void
    {
        $permissionDefinitions = [
            [
                'name' => 'Visualizzare calendario',
                'slug' => 'calendar.view',
                'description' => 'Visualizzare il calendario e gli appuntamenti autorizzati.',
            ],
            [
                'name' => 'Creare appuntamenti',
                'slug' => 'appointments.create',
                'description' => 'Creare nuovi appuntamenti per lo studio.',
            ],
            [
                'name' => 'Modificare appuntamenti',
                'slug' => 'appointments.update',
                'description' => 'Modificare e spostare gli appuntamenti.',
            ],
            [
                'name' => 'Cancellare appuntamenti',
                'slug' => 'appointments.cancel',
                'description' => 'Cancellare gli appuntamenti dello studio.',
            ],
            [
                'name' => 'Aggiornare stato appuntamenti',
                'slug' => 'appointments.status.update',
                'description' => 'Aggiornare lo stato degli appuntamenti.',
            ],
            [
                'name' => 'Consultare disponibilità',
                'slug' => 'availability.view',
                'description' => 'Consultare orari e disponibilità dei professionisti.',
            ],
            [
                'name' => 'Gestire disponibilità',
                'slug' => 'availability.manage',
                'description' => 'Gestire turni e disponibilità dei professionisti.',
            ],
            [
                'name' => 'Richiedere assenze',
                'slug' => 'availability.request',
                'description' => 'Inviare richieste di ferie, permessi e assenze.',
            ],
            [
                'name' => 'Esaminare richieste di assenza',
                'slug' => 'availability.review',
                'description' => 'Approvare o rifiutare richieste di assenza.',
            ],
            [
                'name' => 'Gestire orari dello studio',
                'slug' => 'studio.hours.manage',
                'description' => 'Configurare gli orari settimanali dello studio.',
            ],
            [
                'name' => 'Gestire chiusure dello studio',
                'slug' => 'studio.closures.manage',
                'description' => 'Gestire festività e chiusure straordinarie.',
            ],
            [
                'name' => 'Bloccare sale',
                'slug' => 'rooms.block',
                'description' => 'Gestire blocchi temporanei delle sale.',
            ],
            [
                'name' => 'Visualizzare sale',
                'slug' => 'rooms.view',
                'description' => 'Consultare le sale e le poltrone dello studio.',
            ],
            [
                'name' => 'Creare sale',
                'slug' => 'rooms.create',
                'description' => 'Registrare nuove sale e poltrone.',
            ],
            [
                'name' => 'Modificare sale',
                'slug' => 'rooms.update',
                'description' => 'Modificare le informazioni delle sale.',
            ],
            [
                'name' => 'Aggiornare stato sale',
                'slug' => 'rooms.status.update',
                'description' => 'Attivare o disattivare le sale dello studio.',
            ],

            // Equipment management permissions.
            [
                'name' => 'Visualizzare attrezzature',
                'slug' => 'equipment.view',
                'description' => 'Consultare il catalogo delle attrezzature dello studio.',
            ],
            [
                'name' => 'Registrare attrezzature',
                'slug' => 'equipment.create',
                'description' => 'Registrare nuove attrezzature.',
            ],
            [
                'name' => 'Modificare attrezzature',
                'slug' => 'equipment.update',
                'description' => 'Modificare le informazioni delle attrezzature.',
            ],
            [
                'name' => 'Aggiornare stato attrezzature',
                'slug' => 'equipment.status.update',
                'description' => 'Aggiornare lo stato operativo delle attrezzature.',
            ],

            // Equipment maintenance permissions.
            [
                'name' => 'Visualizzare manutenzioni',
                'slug' => 'equipment.maintenance.view',
                'description' => 'Consultare manutenzioni, guasti e storico degli interventi.',
            ],
            [
                'name' => 'Registrare manutenzioni',
                'slug' => 'equipment.maintenance.create',
                'description' => 'Programmare interventi e segnalare guasti.',
            ],
            [
                'name' => 'Modificare manutenzioni',
                'slug' => 'equipment.maintenance.update',
                'description' => 'Modificare gli interventi segnalati o programmati.',
            ],
            [
                'name' => 'Aggiornare stato manutenzioni',
                'slug' => 'equipment.maintenance.status.update',
                'description' => 'Gestire il ciclo di vita delle manutenzioni.',
            ],

            // Patient CRM permissions.
            [
                'name' => 'Visualizzare pazienti',
                'slug' => 'patients.view',
                'description' => 'Visualizzare le anagrafiche dei pazienti autorizzati.',
            ],
            [
                'name' => 'Creare pazienti',
                'slug' => 'patients.create',
                'description' => 'Registrare nuovi pazienti nello studio.',
            ],
            [
                'name' => 'Modificare pazienti',
                'slug' => 'patients.update',
                'description' => 'Modificare le informazioni amministrative dei pazienti.',
            ],
            [
                'name' => 'Archiviare pazienti',
                'slug' => 'patients.archive',
                'description' => 'Archiviare le anagrafiche dei pazienti.',
            ],
            [
                'name' => 'Ripristinare pazienti',
                'slug' => 'patients.restore',
                'description' => 'Ripristinare le anagrafiche archiviate.',
            ],

            // Inventory management permissions.
            [
                'name' => 'Visualizzare magazzino',
                'slug' => 'inventory.view',
                'description' => 'Consultare prodotti, categorie e disponibilità del magazzino.',
            ],
            [
                'name' => 'Registrare prodotti',
                'slug' => 'inventory.items.create',
                'description' => 'Registrare nuovi prodotti nel magazzino.',
            ],
            [
                'name' => 'Modificare prodotti',
                'slug' => 'inventory.items.update',
                'description' => 'Modificare le informazioni dei prodotti.',
            ],
            [
                'name' => 'Aggiornare stato prodotti',
                'slug' => 'inventory.items.status.update',
                'description' => 'Attivare o disattivare prodotti del magazzino.',
            ],
            [
                'name' => 'Gestire categorie magazzino',
                'slug' => 'inventory.categories.manage',
                'description' => 'Creare, modificare e gestire le categorie dei prodotti.',
            ],
            [
                'name' => 'Consultare movimenti magazzino',
                'slug' => 'inventory.movements.view',
                'description' => 'Consultare lo storico dei carichi, scarichi e rettifiche.',
            ],
            [
                'name' => 'Registrare movimenti magazzino',
                'slug' => 'inventory.movements.create',
                'description' => 'Registrare acquisti, utilizzi, resi e rettifiche delle giacenze.',
            ],

            // Clinical records permissions.
            [
                'name' => 'Visualizzare cartelle cliniche',
                'slug' => 'clinical.records.view',
                'description' => 'Consultare le registrazioni cliniche dei pazienti autorizzati.',
            ],
            [
                'name' => 'Creare registrazioni cliniche',
                'slug' => 'clinical.records.create',
                'description' => 'Inserire nuove registrazioni nella cartella clinica.',
            ],
            [
                'name' => 'Modificare registrazioni cliniche',
                'slug' => 'clinical.records.update',
                'description' => 'Aggiornare le registrazioni cliniche autorizzate.',
            ],

            // Odontogram permissions.
            [
                'name' => 'Visualizzare odontogrammi',
                'slug' => 'clinical.odontograms.view',
                'description' => 'Consultare gli odontogrammi dei pazienti autorizzati.',
            ],
            [
                'name' => 'Gestire odontogrammi',
                'slug' => 'clinical.odontograms.manage',
                'description' => 'Creare e aggiornare gli odontogrammi.',
            ],

            // Patient treatment permissions.
            [
                'name' => 'Visualizzare trattamenti clinici',
                'slug' => 'clinical.treatments.view',
                'description' => 'Consultare i trattamenti dei pazienti autorizzati.',
            ],
            [
                'name' => 'Creare trattamenti clinici',
                'slug' => 'clinical.treatments.create',
                'description' => 'Registrare nuovi trattamenti per i pazienti.',
            ],
            [
                'name' => 'Modificare trattamenti clinici',
                'slug' => 'clinical.treatments.update',
                'description' => 'Aggiornare i trattamenti dei pazienti.',
            ],

            // Clinical document permissions.
            [
                'name' => 'Visualizzare documenti clinici',
                'slug' => 'clinical.documents.view',
                'description' => 'Consultare la documentazione clinica autorizzata.',
            ],
            [
                'name' => 'Caricare documenti clinici',
                'slug' => 'clinical.documents.upload',
                'description' => 'Caricare documenti nella cartella clinica.',
            ],

            // Treatment catalog permissions.
            [
                'name' => 'Visualizzare catalogo prestazioni',
                'slug' => 'treatments.catalog.view',
                'description' => 'Consultare il catalogo delle prestazioni dello studio.',
            ],
            [
                'name' => 'Gestire catalogo prestazioni',
                'slug' => 'treatments.catalog.manage',
                'description' => 'Creare e modificare le prestazioni dello studio.',
            ],
            [
                'name' => 'Gestire categorie prestazioni',
                'slug' => 'treatments.categories.manage',
                'description' => 'Creare e modificare le categorie delle prestazioni.',
            ],

            // Treatment plan permissions.
            [
                'name' => 'Visualizzare piani terapeutici',
                'slug' => 'treatment-plans.view',
                'description' => 'Consultare i piani terapeutici dei pazienti autorizzati.',
            ],
            [
                'name' => 'Creare piani terapeutici',
                'slug' => 'treatment-plans.create',
                'description' => 'Creare piani terapeutici composti da più prestazioni.',
            ],
            [
                'name' => 'Modificare piani terapeutici',
                'slug' => 'treatment-plans.update',
                'description' => 'Aggiornare i piani terapeutici e il loro avanzamento.',
            ],

            // Quote management permissions.
            [
                'name' => 'Visualizzare preventivi',
                'slug' => 'quotes.view',
                'description' => 'Consultare i preventivi dello studio.',
            ],
            [
                'name' => 'Creare preventivi',
                'slug' => 'quotes.create',
                'description' => 'Creare nuovi preventivi per i pazienti.',
            ],
            [
                'name' => 'Modificare preventivi',
                'slug' => 'quotes.update',
                'description' => 'Modificare i preventivi ancora in bozza.',
            ],
            [
                'name' => 'Aggiornare stato preventivi',
                'slug' => 'quotes.status.update',
                'description' => 'Gestire gli stati e le decisioni sui preventivi.',
            ],

            // Invoice management permissions.
            [
                'name' => 'Visualizzare fatture',
                'slug' => 'invoices.view',
                'description' => 'Consultare le fatture dello studio.',
            ],
            [
                'name' => 'Creare fatture',
                'slug' => 'invoices.create',
                'description' => 'Creare fatture a partire dai preventivi accettati.',
            ],
            [
                'name' => 'Modificare fatture',
                'slug' => 'invoices.update',
                'description' => 'Modificare le fatture ancora in bozza.',
            ],
            [
                'name' => 'Emettere fatture',
                'slug' => 'invoices.issue',
                'description' => 'Confermare ed emettere le fatture dello studio.',
            ],
            [
                'name' => 'Annullare fatture',
                'slug' => 'invoices.void',
                'description' => 'Annullare fatture secondo le regole applicative.',
            ],

            // Payment management permissions.
            [
                'name' => 'Visualizzare pagamenti',
                'slug' => 'payments.view',
                'description' => 'Consultare gli incassi, i pagamenti e lo storico dei rimborsi dello studio.',
            ],
            [
                'name' => 'Registrare pagamenti',
                'slug' => 'payments.create',
                'description' => 'Registrare nuovi incassi sulle fatture emesse.',
            ],
            [
                'name' => 'Aggiornare stato pagamenti',
                'slug' => 'payments.status.update',
                'description' => 'Completare o contrassegnare come falliti i pagamenti in attesa.',
            ],
            [
                'name' => 'Registrare rimborsi',
                'slug' => 'payments.refunds.create',
                'description' => 'Registrare rimborsi totali e parziali relativi ai pagamenti.',
            ],
            [
                'name' => 'Aggiornare stato rimborsi',
                'slug' => 'payments.refunds.status.update',
                'description' => 'Completare o contrassegnare come falliti i rimborsi in attesa.',
            ],

            // Staff management permissions.
            [
                'name' => 'Visualizzare personale',
                'slug' => 'staff.view',
                'description' => 'Consultare il personale e i relativi profili dello studio.',
            ],
            [
                'name' => 'Modificare personale',
                'slug' => 'staff.manage',
                'description' => 'Modificare i profili e i ruoli dei collaboratori.',
            ],
            [
                'name' => 'Aggiornare stato personale',
                'slug' => 'staff.status.update',
                'description' => 'Sospendere o riattivare gli account dei collaboratori.',
            ],
            [
                'name' => 'Invitare personale',
                'slug' => 'staff.invite',
                'description' => 'Invitare nuovi collaboratori nello studio.',
            ],
            [
                'name' => 'Visualizzare inviti personale',
                'slug' => 'staff.invitations.view',
                'description' => 'Consultare gli inviti inviati e il loro stato.',
            ],
            [
                'name' => 'Revocare inviti personale',
                'slug' => 'staff.invitations.revoke',
                'description' => 'Revocare inviti ancora non accettati.',
            ],

            // Notification center permissions.
            [
                'name' => 'Visualizzare notifiche',
                'slug' => 'notifications.view',
                'description' => 'Consultare le notifiche personali dello studio.',
            ],
            [
                'name' => 'Gestire notifiche personali',
                'slug' => 'notifications.manage',
                'description' => 'Segnare come lette, ripristinare ed eliminare le proprie notifiche.',
            ],
        ];

        /*
         * Sensitive clinical permissions.
         *
         * This array must contain permission slugs only.
         */
        $clinicalPermissionSlugs = [
            'clinical.records.view',
            'clinical.records.create',
            'clinical.records.update',
            'clinical.odontograms.view',
            'clinical.odontograms.manage',
            'clinical.treatments.view',
            'clinical.treatments.create',
            'clinical.treatments.update',
            'clinical.documents.view',
            'clinical.documents.upload',
            'treatment-plans.view',
            'treatment-plans.create',
            'treatment-plans.update',
        ];

        DB::transaction(function () use (
            $permissionDefinitions,
            $clinicalPermissionSlugs
        ): void {
            /*
             * Create or update all tenant permissions.
             */
            $permissionIds = [];

            foreach ($permissionDefinitions as $definition) {
                $permission = Permission::updateOrCreate(
                    [
                        'slug' => $definition['slug'],
                    ],
                    [
                        'name' => $definition['name'],
                        'scope' => 'tenant',
                        'description' => $definition['description'],
                    ]
                );

                $permissionIds[$definition['slug']] = $permission->id;
            }

            $allTenantPermissions = array_keys($permissionIds);

            /*
             * Administrative roles receive operational permissions,
             * but not sensitive clinical permissions.
             */
            $operationalPermissions = array_values(array_diff(
                $allTenantPermissions,
                $clinicalPermissionSlugs
            ));

            /*
             * Permissions assigned to each tenant role.
             */
            $rolePermissionMap = [
                'owner' => $allTenantPermissions,

                'admin' => $operationalPermissions,

                'dentist' => [
                    'calendar.view',
                    'appointments.create',
                    'appointments.update',
                    'appointments.status.update',
                    'availability.view',
                    'availability.request',
                    'patients.view',
                    'patients.create',
                    'patients.update',
                    'treatments.catalog.view',
                    'inventory.view',
                    'inventory.movements.view',
                    'notifications.view',
                    'notifications.manage',
                    ...$clinicalPermissionSlugs,
                ],

                'hygienist' => [
                    'calendar.view',
                    'appointments.create',
                    'appointments.update',
                    'appointments.status.update',
                    'availability.view',
                    'availability.request',
                    'patients.view',
                    'patients.create',
                    'patients.update',
                    'clinical.odontograms.view',
                    'clinical.treatments.view',
                    'clinical.treatments.create',
                    'clinical.treatments.update',
                    'treatment-plans.view',
                    'treatment-plans.create',
                    'treatment-plans.update',
                    'treatments.catalog.view',
                    'inventory.view',
                    'inventory.movements.view',
                    'notifications.view',
                    'notifications.manage',
                ],

                'assistant' => [
                    'calendar.view',
                    'appointments.create',
                    'appointments.update',
                    'appointments.status.update',
                    'availability.view',
                    'patients.view',
                    'inventory.view',
                    'inventory.movements.view',
                    'notifications.view',
                    'notifications.manage',
                ],

                'receptionist' => [
                    'calendar.view',
                    'appointments.create',
                    'appointments.update',
                    'appointments.cancel',
                    'appointments.status.update',
                    'availability.view',
                    'patients.view',
                    'patients.create',
                    'patients.update',
                    'notifications.view',
                    'notifications.manage',
                ],

                'accountant' => [
                    'quotes.view',
                    'quotes.create',
                    'quotes.update',
                    'quotes.status.update',
                    'treatments.catalog.view',

                    'invoices.view',
                    'invoices.create',
                    'invoices.update',
                    'invoices.issue',
                    'invoices.void',

                    'payments.view',
                    'payments.create',
                    'payments.status.update',
                    'payments.refunds.create',
                    'payments.refunds.status.update',
                    'notifications.view',
                    'notifications.manage',
                ],
            ];

            /*
             * Synchronize role permissions.
             *
             * First remove every assignment managed by this seeder.
             * Then insert only the permissions defined for that role.
             *
             * This also removes outdated permissions that may have
             * remained assigned after previous seeder versions.
             */
            foreach ($rolePermissionMap as $roleSlug => $permissionSlugs) {
                $role = Role::query()
                    ->where('slug', $roleSlug)
                    ->where('scope', 'tenant')
                    ->first();

                if ($role === null) {
                    throw new RuntimeException(
                        "Il ruolo tenant '{$roleSlug}' non esiste. Esegui prima RoleSeeder."
                    );
                }

                DB::table('role_permissions')
                    ->where('role_id', $role->id)
                    ->whereIn('permission_id', array_values($permissionIds))
                    ->delete();

                $rows = [];

                foreach ($permissionSlugs as $permissionSlug) {
                    if (! isset($permissionIds[$permissionSlug])) {
                        throw new RuntimeException(
                            "Il permesso '{$permissionSlug}' non è stato definito nel PermissionSeeder."
                        );
                    }

                    $rows[] = [
                        'role_id' => $role->id,
                        'permission_id' => $permissionIds[$permissionSlug],
                        'created_at' => now(),
                    ];
                }

                if ($rows !== []) {
                    DB::table('role_permissions')->insert($rows);
                }
            }
        });
    }
}
