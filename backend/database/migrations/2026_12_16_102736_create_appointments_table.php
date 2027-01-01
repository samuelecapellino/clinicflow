<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Chiavi candidate necessarie per le foreign key composite.
        Schema::table('patients', function (Blueprint $table) {
            $table->unique(['tenant_id', 'id'], 'patients_tenant_id_id_unique');
        });

        Schema::table('dentists', function (Blueprint $table) {
            $table->unique(['tenant_id', 'id'], 'dentists_tenant_id_id_unique');
        });

        Schema::table('rooms', function (Blueprint $table) {
            $table->unique(['tenant_id', 'id'], 'rooms_tenant_id_id_unique');
        });

        Schema::table('treatments', function (Blueprint $table) {
            $table->unique(['tenant_id', 'id'], 'treatments_tenant_id_id_unique');
        });

        Schema::create('appointments', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->unsignedBigInteger('patient_id');
            $table->unsignedBigInteger('dentist_id');
            $table->unsignedBigInteger('room_id')->nullable();


            $table->foreign(
                ['tenant_id', 'patient_id'],
                'appointments_patient_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('patients')
                ->restrictOnDelete();

            $table->foreign(
                ['tenant_id', 'dentist_id'],
                'appointments_dentist_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('dentists')
                ->restrictOnDelete();

            $table->foreign(
                ['tenant_id', 'room_id'],
                'appointments_room_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('rooms')
                ->restrictOnDelete();

            $table->dateTime('start_at');
            $table->dateTime('end_at');

            $table->enum('status', [
                'scheduled',
                'confirmed',
                'checked_in',
                'in_progress',
                'completed',
                'cancelled',
                'no_show',
            ])->default('scheduled');

            $table->string('title', 150)->nullable();
            $table->text('notes')->nullable();
            $table->text('cancellation_reason')->nullable();

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

            $table->unique(
                ['tenant_id', 'id'],
                'appointments_tenant_id_id_unique'
            );

            $table->index(['tenant_id', 'start_at']);
            $table->index(['tenant_id', 'dentist_id', 'start_at']);
            $table->index(['tenant_id', 'room_id', 'start_at']);
            $table->index(['tenant_id', 'status', 'start_at']);
            $table->index(['tenant_id', 'patient_id', 'start_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('appointments');

        Schema::table('treatments', function (Blueprint $table) {
            $table->dropUnique('treatments_tenant_id_id_unique');
        });

        Schema::table('rooms', function (Blueprint $table) {
            $table->dropUnique('rooms_tenant_id_id_unique');
        });

        Schema::table('dentists', function (Blueprint $table) {
            $table->dropUnique('dentists_tenant_id_id_unique');
        });

        Schema::table('patients', function (Blueprint $table) {
            $table->dropUnique('patients_tenant_id_id_unique');
        });
    }
};
