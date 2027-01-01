<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('treatments', function (Blueprint $table) {
            $table->unsignedBigInteger('category_id')
                ->nullable()
                ->after('tenant_id');

            $table->foreign(
                ['tenant_id', 'category_id'],
                'treatments_category_tenant_foreign'
            )
                ->references(['tenant_id', 'id'])
                ->on('treatment_categories')
                ->restrictOnDelete();

            $table->index(
                ['tenant_id', 'category_id'],
                'treatments_category_index'
            );
        });
    }

    public function down(): void
    {
        Schema::table('treatments', function (Blueprint $table) {
            $table->dropForeign(
                'treatments_category_tenant_foreign'
            );

            $table->dropIndex(
                'treatments_category_index'
            );

            $table->dropColumn('category_id');
        });
    }
};