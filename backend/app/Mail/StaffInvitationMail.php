<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class StaffInvitationMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $firstName,
        public readonly string $studioName,
        public readonly string $roleName,
        public readonly string $acceptanceUrl,
        public readonly string $expiresAt
    ) {
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Sei stato invitato a collaborare su ClinicFlow'
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.staff-invitation'
        );
    }

    public function attachments(): array
    {
        return [];
    }
}