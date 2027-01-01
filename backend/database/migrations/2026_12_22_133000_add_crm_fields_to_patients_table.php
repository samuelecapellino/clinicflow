<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('patients', function (Blueprint $table) {
            $table->unsignedBigInteger('reference_dentist_id')
                ->nullable()
                ->after('tenant_id');

            $table->text('administrative_notes')
                ->nullable()
                ->after('emergency_contact_phone');

            $table->index(
                ['tenant_id', 'reference_dentist_id'],
                'patients_reference_dentist_index'
            );

            $table->foreign(
                ['tenant_id', 'reference_dentist_id'],
                'patients_reference_dentist_tenant_foreign'
            )
                ->references(['tenant_id', 'id'])
                ->on('dentists')
                ->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('patients', function (Blueprint $table) {
            $table->dropForeign(
                'patients_reference_dentist_tenant_foreign'
            );

            $table->dropIndex(
                'patients_reference_dentist_index'
            );

            $table->dropColumn([
                'reference_dentist_id',
                'administrative_notes',
            ]);
        });
    }
};