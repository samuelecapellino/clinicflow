<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        /*
         * Support composite tenant/payment foreign keys.
         * This guarantees that a refund belongs to a payment
         * belonging to the same tenant.
         */
        Schema::table('payments', function (Blueprint $table) {
            $table->unique(
                ['tenant_id', 'id'],
                'payments_tenant_id_id_unique'
            );
        });

        Schema::create('payment_refunds', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->unsignedBigInteger('payment_id');

            $table->string('refund_reference', 100)->nullable();

            $table->decimal('amount', 12, 2);
            $table->char('currency', 3)->default('EUR');

            $table->enum('method', [
                'cash',
                'card',
                'bank_transfer',
                'online',
                'other',
            ]);

            $table->enum('status', [
                'pending',
                'completed',
                'failed',
            ])->default('pending');

            $table->timestamp('refunded_at')->nullable();

            $table->string('reason', 2000);
            $table->text('notes')->nullable();

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

            $table->index(
                ['tenant_id', 'payment_id', 'status'],
                'payment_refunds_tenant_payment_status_index'
            );

            $table->index(
                ['tenant_id', 'refunded_at'],
                'payment_refunds_tenant_refunded_at_index'
            );

            $table->index('refund_reference');

            $table->foreign(
                ['tenant_id', 'payment_id'],
                'payment_refunds_tenant_payment_fk'
            )
                ->references(['tenant_id', 'id'])
                ->on('payments')
                ->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_refunds');

        Schema::table('payments', function (Blueprint $table) {
            $table->dropUnique('payments_tenant_id_id_unique');
        });
    }
};
