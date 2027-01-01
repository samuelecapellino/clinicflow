
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('consents', function (Blueprint $table) {
            $table->id();

            $table->foreignId('tenant_id')
                ->nullable()
                ->constrained('tenants')
                ->nullOnDelete();

            $table->foreignId('user_id')
                ->constrained('users')
                ->cascadeOnDelete();

            $table->string('consent_type', 100);
            $table->string('document_version', 50);

            $table->boolean('accepted');

            $table->timestamp('accepted_at')->nullable();

            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();

            $table->timestamps();

            $table->index(
                ['user_id', 'consent_type', 'document_version'],
                'consents_user_document_index'
            );

            $table->index(
                ['tenant_id', 'consent_type'],
                'consents_tenant_type_index'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('consents');
    }
};
