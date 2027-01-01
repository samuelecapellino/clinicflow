
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventory_items', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->unsignedBigInteger('category_id')->nullable();

            $table->string('code', 80);
            $table->string('name', 180);
            $table->text('description')->nullable();

            $table->string('unit', 30)->default('unit');

            $table->decimal('current_stock', 12, 3)->default(0);
            $table->decimal('minimum_stock', 12, 3)->default(0);

            $table->decimal('unit_cost', 12, 2)->default(0);

            $table->string('supplier_name', 180)->nullable();
            $table->string('supplier_reference', 100)->nullable();

            $table->date('expiration_date')->nullable();
            $table->string('batch_number', 100)->nullable();

            $table->boolean('is_active')->default(true);

            $table->timestamps();
            $table->softDeletes();

            $table->unique(['tenant_id', 'code']);
            $table->unique(['tenant_id', 'id']);

            $table->index(['tenant_id', 'name']);
            $table->index(['tenant_id', 'is_active']);
            $table->index(['tenant_id', 'category_id']);
            $table->index(['tenant_id', 'expiration_date']);

            $table->foreign(['tenant_id', 'category_id'])
                ->references(['tenant_id', 'id'])
                ->on('inventory_categories')
                ->restrictOnDelete();
             });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_items');
    }
};
