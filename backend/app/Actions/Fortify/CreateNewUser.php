<?php

namespace App\Actions\Fortify;

use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Laravel\Fortify\Contracts\CreatesNewUsers;

class CreateNewUser implements CreatesNewUsers
{
    use PasswordValidationRules;

    /**
     * Validate the registration data and create the studio owner.
     */
    public function create(array $input): User
    {
        $validated = Validator::make($input, [
            'clinicName' => [
                'required',
                'string',
                'max:150',
            ],

            'ownerName' => [
                'required',
                'string',
                'max:255',
            ],

            'email' => [
                'required',
                'string',
                'email',
                'max:255',
                Rule::unique(User::class, 'email'),
            ],

            'password' => $this->passwordRules(),

            'termsAccepted' => [
                'accepted',
            ],
        ])->validate();

        $ipAddress = request()->ip();
        $userAgent = request()->userAgent();

        return DB::transaction(function () use (
            $validated,
            $ipAddress,
            $userAgent
        ): User {

            // Retrieve the Owner role from the database.
            $ownerRole = Role::query()
                ->where('slug', 'owner')
                ->where('scope', 'tenant')
                ->firstOrFail();

            // Create the tenant.
            $tenant = Tenant::create([
                'name' => $validated['clinicName'],
                'slug' => $this->generateUniqueTenantSlug(
                    $validated['clinicName']
                ),
                'status' => 'active',
            ]);

            // Create the owner account.
            // The User model's hashed password cast handles hashing.
            $user = User::create([
                'name' => $validated['ownerName'],
                'email' => $validated['email'],
                'password' => $validated['password'],
            ]);

            // Link the owner to the new tenant.
            TenantUser::create([
                'tenant_id' => $tenant->id,
                'user_id' => $user->id,
                'role_id' => $ownerRole->id,
                'status' => 'active',
                'joined_at' => now(),
            ]);

            // Record the acceptance of both legal documents.
            $acceptedAt = now();

            $documents = [
                [
                    'consent_type' => 'terms_of_service',
                    'document_version' => config(
                        'clinicflow.documents.terms_version'
                    ),
                ],
                [
                    'consent_type' => 'privacy_policy',
                    'document_version' => config(
                        'clinicflow.documents.privacy_version'
                    ),
                ],
            ];

            foreach ($documents as $document) {
                $user->consents()->create([
                    'tenant_id' => $tenant->id,
                    'consent_type' => $document['consent_type'],
                    'document_version' => $document['document_version'],
                    'accepted' => true,
                    'accepted_at' => $acceptedAt,
                    'ip_address' => $ipAddress,
                    'user_agent' => $userAgent,
                ]);
            }

            return $user;
        });
    }

    /**
     * Generate a unique slug for the tenant.
     */
    private function generateUniqueTenantSlug(string $name): string
    {
        $baseSlug = Str::slug($name);

        if ($baseSlug === '') {
            $baseSlug = 'studio-dentistico';
        }

        // Keep enough room for a numeric suffix.
        $baseSlug = substr($baseSlug, 0, 160);

        $slug = $baseSlug;
        $suffix = 2;

        while (Tenant::query()->where('slug', $slug)->exists()) {
            $suffixText = '-' . $suffix;

            $slug = substr(
                $baseSlug,
                0,
                180 - strlen($suffixText)
            ) . $suffixText;

            $suffix++;
        }

        return $slug;
    }
}
