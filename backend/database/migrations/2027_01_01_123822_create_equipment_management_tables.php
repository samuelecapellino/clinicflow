<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        /*
        |--------------------------------------------------------------------------
        | Equipment
        |--------------------------------------------------------------------------
        */

        Schema::create('equipments', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->unsignedBigInteger('room_id')->nullable();

            $table->string('code', 80);
            $table->string('name', 180);
            $table->string('category', 100);

            $table->string('brand', 120)->nullable();
            $table->string('model', 120)->nullable();
            $table->string('serial_number', 120)->nullable();

            $table->text('description')->nullable();

            $table->date('purchase_date')->nullable();
            $table->date('warranty_until')->nullable();

            $table->enum('status', [
                'operational',
                'maintenance',
                'out_of_service',
                'retired',
            ])->default('operational');

            $table->timestamps();

            $table->unique(
                ['tenant_id', 'code'],
                'equipments_tenant_code_unique'
            );

            $table->unique(
                ['tenant_id', 'id'],
                'equipments_tenant_id_id_unique'
            );

            $table->index(
                ['tenant_id', 'room_id'],
                'equipments_tenant_room_index'
            );

            $table->index(
                ['tenant_id', 'status'],
                'equipments_tenant_status_index'
            );

            $table->foreign(
                ['tenant_id', 'room_id'],
                'equipments_room_tenant_foreign'
            )
                ->references(['tenant_id', 'id'])
                ->on('rooms')
                ->restrictOnDelete();
        });

        /*
        |--------------------------------------------------------------------------
        | Appointment equipment assignments
        |--------------------------------------------------------------------------
        */

        Schema::create('appointment_equipment', function (Blueprint $table) {
            $table->id();

            $table->unsignedBigInteger('tenant_id');
            $table->unsignedBigInteger('appointment_id');
            $table->unsignedBigInteger('equipment_id');

            $table->timestamps();

            $table->unique(
                ['tenant_id', 'appointment_id', 'equipment_id'],
                'appointment_equipment_unique'
            );

            $table->index(
                ['tenant_id', 'equipment_id'],
                'appointment_equipment_equipment_index'
            );

            $table->foreign(
                ['tenant_id', 'appointment_id'],
                'appointment_equipment_appointment_tenant_foreign'
            )
                ->references(['tenant_id', 'id'])
                ->on('appointments')
                ->cascadeOnDelete();

            $table->foreign(
                ['tenant_id', 'equipment_id'],
                'appointment_equipment_equipment_tenant_foreign'
            )
                ->references(['tenant_id', 'id'])
                ->on('equipments')
                ->restrictOnDelete();
        });

        /*
        |--------------------------------------------------------------------------
        | Equipment maintenance history
        |--------------------------------------------------------------------------
        */

        Schema::create('equipment_maintenances', function (Blueprint $table) {
            $table->id();

            $table->unsignedBigInteger('tenant_id');
            $table->unsignedBigInteger('equipment_id');

            $table->enum('type', [
                'preventive',
                'breakdown',
                'repair',
                'inspection',
            ]);

            $table->enum('status', [
                'reported',
                'scheduled',
                'in_progress',
                'completed',
                'cancelled',
            ])->default('scheduled');

            $table->string('title', 180);
            $table->text('description')->nullable();

            $table->dateTime('start_at');
            $table->dateTime('end_at')->nullable();

            $table->dateTime('reported_at')->nullable();
            $table->dateTime('completed_at')->nullable();

            $table->string('technician_name', 180)->nullable();
            $table->string('vendor_name', 180)->nullable();

            $table->text('work_performed')->nullable();

            $table->decimal('cost', 12, 2)->nullable();

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

            $table->index(
                ['tenant_id', 'equipment_id', 'status'],
                'equipment_maintenances_status_index'
            );

            $table->index(
                ['tenant_id', 'equipment_id', 'start_at', 'end_at'],
                'equipment_maintenances_period_index'
            );

            $table->foreign(
                ['tenant_id', 'equipment_id'],
                'equipment_maintenances_equipment_tenant_foreign'
            )
                ->references(['tenant_id', 'id'])
                ->on('equipments')
                ->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('equipment_maintenances');
        Schema::dropIfExists('appointment_equipment');
        Schema::dropIfExists('equipments');
    }
};