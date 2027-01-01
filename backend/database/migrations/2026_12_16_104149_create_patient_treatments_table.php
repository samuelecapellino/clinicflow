<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('patient_treatments', function (Blueprint $table) {
            $table->id();

            $table->unsignedBigInteger('tenant_id');
            $table->unsignedBigInteger('patient_id');
            $table->unsignedBigInteger('treatment_id');
            $table->unsignedBigInteger('dentist_id')->nullable();

            $table->foreign(
                ['tenant_id', 'patient_id'],
                'patient_treatments_patient_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('patients')
                ->restrictOnDelete();

            $table->foreign(
                ['tenant_id', 'treatment_id'],
                'patient_treatments_treatment_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('treatments')
                ->restrictOnDelete();

            $table->foreign(
                ['tenant_id', 'dentist_id'],
                'patient_treatments_dentist_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('dentists')
                ->restrictOnDelete();

            $table->string('name', 150);
            $table->text('description')->nullable();

            $table->unsignedSmallInteger('quantity')->default(1);
            $table->unsignedSmallInteger('duration_minutes');

            $table->decimal('unit_price', 10, 2);
            $table->decimal('total_price', 10, 2);

            $table->enum('status', [
                'planned',
                'approved',
                'in_progress',
                'completed',
                'cancelled',
                'on_hold',
            ])->default('planned');

            $table->date('planned_date')->nullable();
            $table->dateTime('started_at')->nullable();
            $table->dateTime('completed_at')->nullable();

            $table->text('clinical_notes')->nullable();

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();
            $table->softDeletes();

            $table->index(
                ['tenant_id', 'patient_id', 'status'],
                'patient_treatments_patient_status_index'
            );

            $table->index(['tenant_id', 'dentist_id', 'status']);
            $table->index(['tenant_id', 'planned_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('patient_treatments');
    }
};
