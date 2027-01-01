
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('invoice_items', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->unsignedBigInteger('invoice_id');
            $table->unsignedBigInteger('treatment_id')->nullable();

            $table->string('description', 255);
            $table->unsignedSmallInteger('quantity')->default(1);

            $table->decimal('unit_price', 12, 2);
            $table->decimal('discount_amount', 12, 2)->default(0);
            $table->decimal('tax_rate', 5, 2)->default(0);
            $table->decimal('line_total', 12, 2);

            $table->unsignedSmallInteger('position')->default(0);
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['invoice_id', 'position']);
            $table->index(['tenant_id', 'treatment_id']);

            $table->foreign(['tenant_id', 'invoice_id'])
                ->references(['tenant_id', 'id'])
                ->on('invoices')
                ->cascadeOnDelete();

            $table->foreign(['tenant_id', 'treatment_id'])
                ->references(['tenant_id', 'id'])
                ->on('treatments')
                ->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoice_items');
    }
};
