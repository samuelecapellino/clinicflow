<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('notifications', function (Blueprint $table) {
            $table->string('event_key', 120)
                ->nullable()
                ->after('type');

            $table->unique(
                ['tenant_id', 'user_id', 'event_key'],
                'notifications_tenant_user_event_unique'
            );
        });
    }

    public function down(): void
    {
        Schema::table('notifications', function (Blueprint $table) {
            $table->dropUnique(
                'notifications_tenant_user_event_unique'
            );

            $table->dropColumn('event_key');
        });
    }
};
