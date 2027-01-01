
import { useState, type FormEvent } from 'react'
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    KeyRound,
    LockKeyhole,
    ShieldCheck,
    Smartphone,
} from 'lucide-react'
import { Link } from 'react-router'

import { Badge, Button, Card } from '../../../components/ui'

export function MfaSetupPage() {
    const [verificationCode, setVerificationCode] = useState('')
    const [message, setMessage] = useState('')

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        setMessage(
            'Codice inserito correttamente nel modulo dimostrativo. La verifica MFA effettiva sarà gestita dal backend Laravel.',
        )
    }

    return (
        <Card className="w-full p-6 sm:p-9">

            <Badge variant="primary" className="mb-5 w-fit">
                Account security
            </Badge>

            <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                <ShieldCheck size={27} />
            </div>

            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Autenticazione a più fattori
            </h2>

            <p className="mt-3 text-sm leading-7 text-content-muted">
                Proteggi il tuo account ClinicFlow aggiungendo un ulteriore
                livello di sicurezza tramite un'app di autenticazione.
            </p>

            {/* Step 1 */}
            <div className="mt-8 rounded-card border border-white/10 bg-white/[0.03] p-5">

                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-300">
                        <Smartphone size={21} />
                    </div>

                    <div>
                        <p className="text-sm font-semibold text-content">
                            Passaggio 1
                        </p>
                        <p className="text-xs text-content-muted">
                            Collega un'app di autenticazione
                        </p>
                    </div>
                </div>

                <div className="mt-5 flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-violet-400/25 bg-slate-950/30 p-5 text-center">

                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-500/10 text-violet-300">
                        <KeyRound size={23} />
                    </div>

                    <p className="mt-3 text-sm font-medium">
                        Codice QR di configurazione
                    </p>

                    <p className="mt-2 max-w-xs text-xs leading-5 text-content-muted">
                        Il QR code e la chiave segreta verranno generati
                        dal backend durante la configurazione reale della MFA.
                    </p>

                    <Badge variant="warning" className="mt-4">
                        Integrazione backend necessaria
                    </Badge>

                </div>

                <p className="mt-4 text-xs leading-6 text-content-muted">
                    Utilizza un'app di autenticazione compatibile con
                    codici temporanei TOTP per completare la configurazione.
                </p>

            </div>

            {/* Step 2 */}
            <div className="mt-5 rounded-card border border-white/10 bg-white/[0.03] p-5">

                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-300">
                        <LockKeyhole size={21} />
                    </div>

                    <div>
                        <p className="text-sm font-semibold text-content">
                            Passaggio 2
                        </p>
                        <p className="text-xs text-content-muted">
                            Inserisci il codice di verifica
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="mt-5 space-y-4">

                    <div>
                        <label
                            htmlFor="mfa-code"
                            className="mb-2 block text-sm font-medium"
                        >
                            Codice di autenticazione
                        </label>

                        <input
                            id="mfa-code"
                            name="verificationCode"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            pattern="[0-9]{6}"
                            maxLength={6}
                            value={verificationCode}
                            onChange={(event) => {
                                setVerificationCode(
                                    event.target.value.replace(/\D/g, '').slice(0, 6),
                                )
                                setMessage('')
                            }}
                            placeholder="000000"
                            required
                            className="w-full rounded-control border border-outline bg-slate-950/40 px-4 py-4 text-center text-2xl font-bold tracking-[0.5em] text-content outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                        />

                        <p className="mt-2 text-xs text-content-subtle">
                            Inserisci il codice temporaneo di 6 cifre generato
                            dalla tua app di autenticazione.
                        </p>
                    </div>

                    {message && (
                        <p
                            role="status"
                            className="rounded-control border border-cyan-400/20 bg-cyan-500/10 p-3 text-xs leading-5 text-cyan-200"
                        >
                            {message}
                        </p>
                    )}

                    <Button
                        type="submit"
                        fullWidth
                        size="lg"
                        disabled={verificationCode.length !== 6}
                    >
                        Verifica codice
                        <ArrowRight size={17} />
                    </Button>

                </form>

            </div>

            {/* Security information */}
            <div className="mt-6 flex items-start gap-3 rounded-control border border-emerald-400/15 bg-emerald-500/[0.05] p-4">
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-400" />

                <p className="text-xs leading-6 text-content-muted">
                    La configurazione definitiva includerà la verifica
                    del codice, la gestione delle sessioni e i codici
                    di recupero per gli accessi futuri.
                </p>
            </div>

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
