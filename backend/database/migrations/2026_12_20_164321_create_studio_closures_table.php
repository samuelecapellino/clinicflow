<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('studio_closures', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->string('title', 150);

            $table->enum('type', [
                'public_holiday',
                'holiday',
                'special_closure',
                'other',
            ])->default('other');

            $table->dateTime('start_at');
            $table->dateTime('end_at');

            $table->string('reason', 255)->nullable();

            $table->boolean('is_active')->default(true);

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

            $table->index(
                ['tenant_id', 'start_at', 'end_at', 'is_active'],
                'studio_closures_period_index'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('studio_closures');
    }
};