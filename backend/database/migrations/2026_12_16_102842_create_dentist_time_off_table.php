<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('dentist_time_off', function (Blueprint $table) {
            $table->id();

            $table->unsignedBigInteger('tenant_id');
            $table->unsignedBigInteger('dentist_id');

            $table->foreign(
                ['tenant_id', 'dentist_id'],
                'dentist_time_off_dentist_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('dentists')
                ->cascadeOnDelete();

            $table->dateTime('start_at');
            $table->dateTime('end_at');

            $table->enum('type', [
                'vacation',
                'sick_leave',
                'personal',
                'training',
                'other',
            ])->default('other');

            $table->string('reason', 255)->nullable();

            $table->enum('status', [
                'pending',
                'approved',
                'rejected',
            ])->default('approved');

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

            $table->index(
                ['tenant_id', 'dentist_id', 'start_at', 'end_at'],
                'dentist_time_off_period_index'
            );

            $table->index(['tenant_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('dentist_time_off');
    }
};
