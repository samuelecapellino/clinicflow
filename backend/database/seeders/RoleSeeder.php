<?php

namespace Database\Seeders;

use App\Models\Role;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class RoleSeeder extends Seeder
{
    /**
     * Seed the application's roles.
     */
    public function run(): void
    {
        $roles = [
            [
                'name' => 'Owner',
                'slug' => 'owner',
                'scope' => 'tenant',
                'description' => 'Proprietario dello studio con accesso completo alle funzionalità del tenant.',
            ],
            [
                'name' => 'Admin',
                'slug' => 'admin',
                'scope' => 'tenant',
                'description' => 'Amministratore dello studio.',
            ],
            [
                'name' => 'Dentista',
                'slug' => 'dentist',
                'scope' => 'tenant',
                'description' => 'Professionista odontoiatra.',
            ],
            [
                'name' => 'Igienista',
                'slug' => 'hygienist',
                'scope' => 'tenant',
                'description' => 'Professionista specializzato in igiene dentale.',
            ],
            [
                'name' => 'Assistente',
                'slug' => 'assistant',
                'scope' => 'tenant',
                'description' => 'Assistente dello studio dentistico.',
            ],
            [
                'name' => 'Receptionist',
                'slug' => 'receptionist',
                'scope' => 'tenant',
                'description' => 'Gestione reception e appuntamenti.',
            ],
            [
                'name' => 'Accountant',
                'slug' => 'accountant',
                'scope' => 'tenant',
                'description' => 'Gestione amministrativa e finanziaria.',
            ],
            [
                'name' => 'Super Admin',
                'slug' => 'super-admin',
                'scope' => 'platform',
                'description' => 'Amministratore della piattaforma ClinicFlow.',
            ],
        ];

        DB::transaction(function () use ($roles): void {
            foreach ($roles as $role) {
                Role::updateOrCreate(
                    ['slug' => $role['slug']],
                    [
                        'name' => $role['name'],
                        'scope' => $role['scope'],
                        'description' => $role['description'],
                    ]
                );
            }
        });
    }
}
