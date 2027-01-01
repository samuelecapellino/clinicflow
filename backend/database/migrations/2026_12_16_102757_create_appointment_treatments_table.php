<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('appointment_treatments', function (Blueprint $table) {
            $table->id();

            $table->unsignedBigInteger('tenant_id');
            $table->unsignedBigInteger('appointment_id');
            $table->unsignedBigInteger('treatment_id');

            $table->foreign(
                ['tenant_id', 'appointment_id'],
                'appointment_treatments_appointment_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('appointments')
                ->cascadeOnDelete();

            $table->foreign(
                ['tenant_id', 'treatment_id'],
                'appointment_treatments_treatment_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('treatments')
                ->restrictOnDelete();

            $table->decimal('price', 10, 2);
            $table->unsignedSmallInteger('duration_minutes');

            $table->unsignedSmallInteger('quantity')->default(1);
            $table->text('notes')->nullable();

            $table->timestamp('created_at')->useCurrent();

            $table->unique(
                ['appointment_id', 'treatment_id'],
                'appointment_treatments_appointment_treatment_unique'
            );

            $table->index(['tenant_id', 'treatment_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('appointment_treatments');
    }
};
