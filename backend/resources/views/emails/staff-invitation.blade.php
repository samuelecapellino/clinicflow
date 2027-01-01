<!DOCTYPE html>
<html lang="it">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title>Invito ClinicFlow</title>
</head>

<body style="margin: 0; padding: 32px 16px; background-color: #f5f3ff; font-family: Arial, sans-serif; color: #29244f;">

    <div style="max-width: 560px; margin: 0 auto; padding: 36px; background-color: #ffffff; border-radius: 18px;">

        <div style="margin-bottom: 28px; font-size: 24px; font-weight: bold;">
            Clinic<span style="color: #8b5cf6;">Flow</span>
        </div>

        <h1 style="font-size: 24px; margin-bottom: 20px;">
            Ciao {{ $firstName }}!
        </h1>

        <p style="font-size: 15px; line-height: 1.7;">
            Sei stato invitato a collaborare con
            <strong>{{ $studioName }}</strong>
            utilizzando ClinicFlow.
        </p>

        <p style="font-size: 15px; line-height: 1.7;">
            Il ruolo assegnato è:
            <strong>{{ $roleName }}</strong>.
        </p>

        <p style="font-size: 15px; line-height: 1.7;">
            Per entrare nello studio e completare la registrazione,
            utilizza il pulsante seguente.
        </p>

        <div style="margin: 30px 0;">
            <a href="{{ $acceptanceUrl }}"
                style="display: inline-block; padding: 14px 24px; border-radius: 10px; background-color: #7c3aed; color: #ffffff; font-size: 15px; font-weight: bold; text-decoration: none;">
                Accetta l'invito
            </a>
        </div>

        <p style="font-size: 13px; line-height: 1.6; color: #6b6585;">
            Il link è valido fino al
            <strong>{{ $expiresAt }}</strong>.
        </p>

        <p style="font-size: 13px; line-height: 1.6; color: #6b6585;">
            Se non riconosci questo invito, puoi ignorare questa email.
        </p>

        <hr style="margin: 28px 0; border: 0; border-top: 1px solid #e9e5f5;">

        <p style="font-size: 12px; color: #9993ad;">
            ClinicFlow – Dental Practice Management
        </p>

    </div>

</body>

</html>
