<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('odontograms', function (Blueprint $table) {
            $table->id();

            $table->unsignedBigInteger('tenant_id');
            $table->unsignedBigInteger('patient_id');

            $table->foreign(
                ['tenant_id', 'patient_id'],
                'odontograms_patient_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('patients')
                ->restrictOnDelete();

            $table->json('chart_data');

            $table->unsignedSmallInteger('schema_version')->default(1);

            $table->dateTime('recorded_at');

            $table->string('notes', 1000)->nullable();

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

            $table->index(
                ['tenant_id', 'patient_id', 'recorded_at'],
                'odontograms_patient_date_index'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('odontograms');
    }
};
