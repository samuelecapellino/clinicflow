<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('staff_invitations', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->string('first_name', 100);
            $table->string('last_name', 100);
            $table->string('email', 255);
            $table->string('phone', 40)->nullable();

            $table->foreignId('role_id')
                ->constrained('roles')
                ->restrictOnDelete();

            // Professional profile fields.
            $table->string('professional_license_number', 100)
                ->nullable();

            $table->string('specialization', 150)
                ->nullable();

            $table->text('biography')->nullable();

            $table->char('calendar_color', 7)
                ->default('#6366F1');

            // Store only the SHA-256 hash of the invitation token.
            $table->char('token_hash', 64)->unique();

            $table->timestamp('expires_at');

            $table->timestamp('accepted_at')->nullable();

            $table->foreignId('accepted_user_id')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamp('revoked_at')->nullable();

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

            $table->index(
                ['tenant_id', 'email'],
                'staff_invitations_tenant_email_index'
            );

            $table->index(
                ['tenant_id', 'expires_at'],
                'staff_invitations_tenant_expires_index'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('staff_invitations');
    }
};