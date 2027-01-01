<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('clinical_records', function (Blueprint $table) {
            $table->id();

            $table->unsignedBigInteger('tenant_id');
            $table->unsignedBigInteger('patient_id');

            $table->foreign('tenant_id', 'clinical_records_tenant_foreign')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign(
                ['tenant_id', 'patient_id'],
                'clinical_records_patient_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('patients')
                ->restrictOnDelete();

            $table->dateTime('recorded_at');

            $table->string('record_type', 50)->default('visit');
            $table->string('title', 150)->nullable();

            $table->longText('anamnesis')->nullable();
            $table->longText('diagnosis')->nullable();
            $table->longText('notes')->nullable();
            $table->longText('clinical_findings')->nullable();

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();
            $table->softDeletes();

            $table->unique(
                ['tenant_id', 'id'],
                'clinical_records_tenant_id_id_unique'
            );

            $table->index(
                ['tenant_id', 'patient_id', 'recorded_at'],
                'clinical_records_patient_date_index'
            );

            $table->index(['tenant_id', 'record_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('clinical_records');
    }
};
