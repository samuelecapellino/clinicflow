
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('tenants', function (Blueprint $table) {
            $table->id();

            $table->string('name', 150);

            $table->string('slug', 180)->unique();

            $table->enum('status', ['active', 'suspended'])
                ->default('active');

            $table->string('timezone', 60)
                ->default('Europe/Madrid');

            $table->char('currency', 3)
                ->default('EUR');

            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('tenants');
    }
};
