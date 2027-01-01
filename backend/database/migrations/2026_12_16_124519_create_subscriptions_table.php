
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subscriptions', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->string('provider', 50)->default('manual');
            $table->string('provider_subscription_id', 150)->nullable();

            $table->string('plan', 80);
            $table->string('status', 50)->default('trial');

            $table->char('currency', 3)->default('EUR');
            $table->decimal('amount', 12, 2)->default(0);

            $table->timestamp('trial_ends_at')->nullable();
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();

            $table->json('metadata')->nullable();

            $table->timestamps();

            $table->index(
                ['tenant_id', 'status'],
                'subscriptions_tenant_status_index'
            );

            $table->index(
                ['tenant_id', 'ends_at'],
                'subscriptions_tenant_ends_index'
            );

            $table->unique(
                ['provider', 'provider_subscription_id'],
                'subscriptions_provider_id_unique'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscriptions');
    }
};
