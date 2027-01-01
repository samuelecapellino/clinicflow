<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('patient_treatments', function (Blueprint $table) {
            $table->unsignedBigInteger('treatment_plan_id')
                ->nullable()
                ->after('patient_id');

            $table->unsignedSmallInteger('position')
                ->default(0)
                ->after('treatment_plan_id');

            $table->foreign(
                ['tenant_id', 'treatment_plan_id'],
                'patient_treatments_plan_tenant_foreign'
            )
                ->references(['tenant_id', 'id'])
                ->on('treatment_plans')
                ->restrictOnDelete();

            $table->index(
                ['tenant_id', 'treatment_plan_id'],
                'patient_treatments_plan_index'
            );

            $table->unique(
                ['tenant_id', 'treatment_plan_id', 'position'],
                'patient_treatment_plan_position_unique'
            );
        });
    }

    public function down(): void
    {
        Schema::table('patient_treatments', function (Blueprint $table) {
            $table->dropForeign(
                'patient_treatments_plan_tenant_foreign'
            );

            $table->dropIndex(
                'patient_treatments_plan_index'
            );

            $table->dropUnique(
                'patient_treatment_plan_position_unique'
            );

            $table->dropColumn([
                'treatment_plan_id',
                'position',
            ]);
        });
    }
};