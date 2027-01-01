<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('dentist_availabilities', function (Blueprint $table) {
            $table->id();

            $table->unsignedBigInteger('tenant_id');
            $table->unsignedBigInteger('dentist_id');

            $table->foreign(
                ['tenant_id', 'dentist_id'],
                'dentist_availabilities_dentist_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('dentists')
                ->cascadeOnDelete();

            $table->unsignedTinyInteger('day_of_week');

            $table->time('start_time');
            $table->time('end_time');

            $table->date('effective_from')->nullable();
            $table->date('effective_until')->nullable();

            $table->boolean('is_active')->default(true);

            $table->timestamps();

            $table->index(
                ['tenant_id', 'dentist_id', 'day_of_week', 'is_active'],
                'dentist_availabilities_schedule_index'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('dentist_availabilities');
    }
};
