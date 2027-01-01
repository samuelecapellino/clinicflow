
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->unsignedBigInteger('inventory_item_id');

            $table->enum('type', [
                'purchase',
                'usage',
                'return',
                'adjustment_in',
                'adjustment_out',
                'initial_stock',
            ]);

            $table->decimal('quantity', 12, 3);

            $table->decimal('unit_cost', 12, 2)->nullable();

            $table->string('reference', 120)->nullable();
            $table->text('notes')->nullable();

            $table->timestamp('occurred_at');

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

            $table->index(['tenant_id', 'inventory_item_id', 'occurred_at']);
            $table->index(['tenant_id', 'type', 'occurred_at']);

            $table->foreign(['tenant_id', 'inventory_item_id'])
                ->references(['tenant_id', 'id'])
                ->on('inventory_items')
                ->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
    }
};
