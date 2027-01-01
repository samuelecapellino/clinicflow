<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('patients', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->string('patient_number', 50);

            $table->string('first_name', 100);
            $table->string('last_name', 100);

            $table->string('email', 255)->nullable();
            $table->string('phone', 30)->nullable();

            $table->date('date_of_birth')->nullable();
            $table->string('gender', 30)->nullable();

            $table->string('address', 255)->nullable();
            $table->string('city', 100)->nullable();
            $table->string('postal_code', 20)->nullable();

            $table->string('emergency_contact_name', 200)->nullable();
            $table->string('emergency_contact_phone', 30)->nullable();

            $table->boolean('is_active')->default(true);

            $table->timestamps();
            $table->softDeletes();

            $table->unique(
                ['tenant_id', 'patient_number'],
                'patients_tenant_number_unique'
            );

            $table->index(['tenant_id', 'last_name', 'first_name']);
            $table->index(['tenant_id', 'email']);
            $table->index(['tenant_id', 'phone']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('patients');
    }
};
