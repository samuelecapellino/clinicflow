<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('room_blocks', function (Blueprint $table) {
            $table->id();

            $table->unsignedBigInteger('tenant_id');
            $table->unsignedBigInteger('room_id');

            $table->foreign(
                ['tenant_id', 'room_id'],
                'room_blocks_room_tenant_foreign'
            )
                ->references(['tenant_id', 'id'])
                ->on('rooms')
                ->cascadeOnDelete();

            $table->dateTime('start_at');
            $table->dateTime('end_at');

            $table->enum('type', [
                'maintenance',
                'repair',
                'cleaning',
                'other',
            ])->default('other');

            $table->string('reason', 255)->nullable();

            $table->enum('status', [
                'active',
                'cancelled',
            ])->default('active');

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

            $table->index(
                ['tenant_id', 'room_id', 'start_at', 'end_at'],
                'room_blocks_period_index'
            );

            $table->index(
                ['tenant_id', 'status'],
                'room_blocks_status_index'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('room_blocks');
    }
};