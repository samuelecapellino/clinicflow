
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->foreignId('tenant_id')
                ->constrained('tenants')
                ->cascadeOnDelete();

            $table->foreignId('user_id')
                ->nullable()
                ->constrained('users')
                ->cascadeOnDelete();

            $table->string('type', 150);
            $table->string('title', 180);
            $table->text('message')->nullable();

            $table->json('data')->nullable();

            $table->timestamp('read_at')->nullable();
            $table->timestamp('expires_at')->nullable();

            $table->timestamps();

            $table->index(
                ['tenant_id', 'user_id', 'read_at'],
                'notifications_tenant_user_read_index'
            );

            $table->index(
                ['tenant_id', 'created_at'],
                'notifications_tenant_created_index'
            );

            $table->index(
                ['tenant_id', 'expires_at'],
                'notifications_tenant_expires_index'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications');
    }
};
