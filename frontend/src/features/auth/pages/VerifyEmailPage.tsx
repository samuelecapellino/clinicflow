import { useEffect, useState, type FormEvent } from 'react'
import axios from 'axios'
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    Mail,
    RefreshCw,
    ShieldCheck,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router'

import { Badge, Button, Card } from '../../../components/ui'
import {
    getAuthenticatedUser,
    resendVerificationEmail,
} from '../services/authService'

type VerificationStatus =
    | 'idle'
    | 'checking'
    | 'verified'
    | 'not-verified'
    | 'unavailable'

export function VerifyEmailPage() {
    const [searchParams] = useSearchParams()

    const verificationAttempted =
        searchParams.get('verified') === '1'

    const [verificationStatus, setVerificationStatus] =
        useState<VerificationStatus>(
            verificationAttempted ? 'checking' : 'idle',
        )

    const [verifiedEmail, setVerifiedEmail] = useState('')

    const [isSubmitting, setIsSubmitting] = useState(false)
    const [requestSent, setRequestSent] = useState(false)
    const [message, setMessage] = useState('')
    const [hasError, setHasError] = useState(false)

    // Confirm the verification status with Laravel.
    useEffect(() => {
        if (!verificationAttempted) {
            return
        }

        let isActive = true

        async function checkVerificationStatus() {
            try {
                const user = await getAuthenticatedUser()

                if (!isActive) {
                    return
                }

                setVerifiedEmail(user.email)

                setVerificationStatus(
                    user.email_verified_at
                        ? 'verified'
                        : 'not-verified',
                )
            } catch {
                if (isActive) {
                    setVerificationStatus('unavailable')
                }
            }
        }

        void checkVerificationStatus()

        return () => {
            isActive = false
        }
    }, [verificationAttempted])

    async function handleResend(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault()

        if (isSubmitting) {
            return
        }

        setIsSubmitting(true)
        setHasError(false)
        setMessage('')
        setRequestSent(false)

        try {
            await resendVerificationEmail()

            setRequestSent(true)

            setMessage(
                'Laravel ha accettato la richiesta. Nell’ambiente locale il messaggio viene registrato nel log del backend, non spedito a una casella email.',
            )
        } catch (error: unknown) {
            setHasError(true)

            if (axios.isAxiosError(error)) {
                const status = error.response?.status

                if (status === 401) {
                    setMessage(
                        'La sessione non è più attiva. Accedi nuovamente prima di richiedere un altro collegamento.',
                    )
                } else if (status === 419) {
                    setMessage(
                        'La sessione di sicurezza è scaduta. Ricarica la pagina e riprova.',
                    )
                } else if (status === 429) {
                    setMessage(
                        'Hai effettuato troppe richieste. Attendi prima di riprovare.',
                    )
                } else {
                    setMessage(
                        'Non è stato possibile richiedere un nuovo collegamento. Riprova.',
                    )
                }
            } else {
                setMessage(
                    'Impossibile contattare il server Laravel.',
                )
            }
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <Card className="w-full p-6 sm:p-9">

            {verificationStatus === 'checking' ? (
                <>
                    <Badge variant="info" className="mb-5 w-fit">
                        Verifica account
                    </Badge>

                    <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-500/10 text-cyan-300">
                        <ShieldCheck size={26} />
                    </div>

                    <h2 className="text-2xl font-bold tracking-tight">
                        Verifica in corso
                    </h2>

                    <p className="mt-3 text-sm leading-7 text-content-muted">
                        Stiamo controllando con il server ClinicFlow
                        che il tuo indirizzo email sia stato verificato.
                    </p>
                </>
            ) : verificationStatus === 'verified' ? (
                <>
                    <Badge variant="success" className="mb-5 w-fit">
                        Account verificato
                    </Badge>

                    <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-500/10 text-emerald-400">
                        <CheckCircle2 size={26} />
                    </div>

                    <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                        Email verificata!
                    </h2>

                    <p className="mt-3 text-sm leading-7 text-content-muted">
                        Il tuo indirizzo email è stato verificato
                        correttamente. La registrazione del tuo account
                        ClinicFlow ha superato questo passaggio.
                    </p>

                    <div className="mt-6 rounded-control border border-white/10 bg-white/[0.03] p-4">
                        <p className="text-xs text-content-muted">
                            Indirizzo verificato
                        </p>

                        <p className="mt-1 break-all text-sm font-medium text-content">
                            {verifiedEmail}
                        </p>
                    </div>

                    <Link to="/login" className="mt-7 block">
                        <Button fullWidth size="lg">
                            Vai al login
                            <ArrowRight size={17} />
                        </Button>
                    </Link>
                </>
            ) : verificationStatus === 'not-verified' ? (
                <>
                    <Badge variant="warning" className="mb-5 w-fit">
                        Verifica non completata
                    </Badge>

                    <h2 className="text-2xl font-bold tracking-tight">
                        Indirizzo non verificato
                    </h2>

                    <p className="mt-3 text-sm leading-7 text-content-muted">
                        Il server non ha ancora registrato la verifica
                        del tuo indirizzo email.
                    </p>

                    <Link to="/login" className="mt-7 block">
                        <Button fullWidth variant="secondary">
                            Torna al login
                        </Button>
                    </Link>
                </>
            ) : verificationStatus === 'unavailable' ? (
                <>
                    <Badge variant="warning" className="mb-5 w-fit">
                        Sessione non disponibile
                    </Badge>

                    <h2 className="text-2xl font-bold tracking-tight">
                        Verifica dello stato non riuscita
                    </h2>

                    <p className="mt-3 text-sm leading-7 text-content-muted">
                        Non siamo riusciti a controllare lo stato
                        dell'account. Accedi nuovamente e riprova.
                    </p>

                    <Link to="/login" className="mt-7 block">
                        <Button fullWidth variant="secondary">
                            Vai al login
                            <ArrowRight size={17} />
                        </Button>
                    </Link>
                </>
            ) : (
                <>
                    <Badge variant="info" className="mb-5 w-fit">
                        Verifica account
                    </Badge>

                    <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-500/10 text-cyan-300">
                        <ShieldCheck size={26} />
                    </div>

                    <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                        Verifica la tua email
                    </h2>

                    <p className="mt-3 text-sm leading-7 text-content-muted">
                        Per completare l'attivazione del tuo account,
                        utilizza il collegamento ricevuto via email.
                        Puoi richiederne uno nuovo se necessario.
                    </p>

                    {message && (
                        <p
                            role={hasError ? 'alert' : 'status'}
                            className={`mt-6 rounded-control border p-3 text-xs leading-5 ${hasError
                                    ? 'border-rose-400/20 bg-rose-500/10 text-rose-300'
                                    : 'border-cyan-400/20 bg-cyan-500/10 text-cyan-200'
                                }`}
                        >
                            {message}
                        </p>
                    )}

                    {requestSent && (
                        <div className="mt-4 flex items-start gap-3 rounded-control border border-cyan-400/20 bg-cyan-500/10 p-4">
                            <Mail
                                size={18}
                                className="mt-0.5 shrink-0 text-cyan-300"
                            />

                            <p className="text-xs leading-5 text-cyan-200">
                                Controlla il log Laravel per trovare
                                il nuovo collegamento di verifica.
                            </p>
                        </div>
                    )}

                    <form
                        onSubmit={handleResend}
                        className="mt-8"
                    >
                        <Button
                            type="submit"
                            fullWidth
                            size="lg"
                            disabled={isSubmitting}
                        >
                            <RefreshCw size={17} />
                            {isSubmitting
                                ? 'Richiesta in corso...'
                                : 'Richiedi un nuovo collegamento'}
                        </Button>
                    </form>
                </>
            )}

            <div className="my-7 border-t border-white/10" />

            <Link
                to="/login"
                className="flex items-center justify-center gap-2 text-sm text-content-muted transition hover:text-white"
            >
                <ArrowLeft size={15} />
                Torna alla pagina di accesso
            </Link>

        </Card>
    )
}
