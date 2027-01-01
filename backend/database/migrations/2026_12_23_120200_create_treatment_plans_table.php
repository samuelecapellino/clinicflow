<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('treatment_plans', function (Blueprint $table) {
            $table->id();

            $table->unsignedBigInteger('tenant_id');
            $table->unsignedBigInteger('patient_id');
            $table->unsignedBigInteger('dentist_id')->nullable();

            $table->string('plan_number', 50);
            $table->string('title', 150);

            $table->enum('status', [
                'draft',
                'proposed',
                'approved',
                'in_progress',
                'completed',
                'cancelled',
                'on_hold',
            ])->default('draft');

            $table->text('notes')->nullable();

            $table->dateTime('proposed_at')->nullable();
            $table->dateTime('approved_at')->nullable();
            $table->dateTime('started_at')->nullable();
            $table->dateTime('completed_at')->nullable();

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();
            $table->softDeletes();

            $table->unique(
                ['tenant_id', 'id'],
                'treatment_plans_tenant_id_unique'
            );

            $table->unique(
                ['tenant_id', 'plan_number'],
                'treatment_plans_tenant_number_unique'
            );

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign(
                ['tenant_id', 'patient_id'],
                'treatment_plans_patient_tenant_foreign'
            )
                ->references(['tenant_id', 'id'])
                ->on('patients')
                ->restrictOnDelete();

            $table->foreign(
                ['tenant_id', 'dentist_id'],
                'treatment_plans_dentist_tenant_foreign'
            )
                ->references(['tenant_id', 'id'])
                ->on('dentists')
                ->restrictOnDelete();

            $table->index(
                ['tenant_id', 'patient_id', 'status'],
                'treatment_plans_patient_status_index'
            );

            $table->index(
                ['tenant_id', 'dentist_id', 'status'],
                'treatment_plans_dentist_status_index'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('treatment_plans');
    }
};