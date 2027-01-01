<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('clinical_documents', function (Blueprint $table) {
            $table->id();

            $table->unsignedBigInteger('tenant_id');
            $table->unsignedBigInteger('patient_id');
            $table->unsignedBigInteger('clinical_record_id')->nullable();

            $table->foreign(
                ['tenant_id', 'patient_id'],
                'clinical_documents_patient_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('patients')
                ->restrictOnDelete();

            $table->foreign(
                ['tenant_id', 'clinical_record_id'],
                'clinical_documents_record_tenant_foreign'
            )->references(['tenant_id', 'id'])
                ->on('clinical_records')
                ->restrictOnDelete();

            $table->string('document_type', 80);
            $table->string('original_name', 255);
            $table->string('stored_name', 255);
            $table->string('disk', 50)->default('private');
            $table->string('file_path', 1000);

            $table->string('mime_type', 150);
            $table->unsignedBigInteger('file_size');

            $table->string('description', 500)->nullable();

            $table->foreignId('uploaded_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();
            $table->softDeletes();

            $table->index(
                ['tenant_id', 'patient_id', 'created_at'],
                'clinical_documents_patient_date_index'
            );

            $table->index(['tenant_id', 'document_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('clinical_documents');
    }
};
