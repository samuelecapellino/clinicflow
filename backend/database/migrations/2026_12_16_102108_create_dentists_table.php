<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('dentists', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->foreignId('tenant_user_id')
                ->constrained('tenant_users')
                ->cascadeOnDelete();

            $table->string('professional_license_number', 100)->nullable();
            $table->string('specialization', 150)->nullable();
            $table->text('biography')->nullable();

            $table->char('calendar_color', 7)->default('#6366F1');
            $table->boolean('is_active')->default(true);

            $table->timestamps();

            $table->unique(
                ['tenant_id', 'tenant_user_id'],
                'dentists_tenant_membership_unique'
            );

            $table->unique(
                ['tenant_id', 'professional_license_number'],
                'dentists_tenant_license_unique'
            );

            $table->index(['tenant_id', 'is_active']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('dentists');
    }
};
