
import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, Mail } from 'lucide-react'
import { Link } from 'react-router'

import { Badge, Button, Card } from '../../../components/ui'

export function ForgotPasswordPage() {
    const [email, setEmail] = useState('')
    const [submitted, setSubmitted] = useState(false)

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setSubmitted(true)
    }

    return (
        <Card className="w-full p-6 sm:p-9">

            {!submitted ? (
                <>
                    <Badge variant="primary" className="mb-5 w-fit">
                        Recupero account
                    </Badge>

                    <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                        <Mail size={25} />
                    </div>

                    <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                        Password dimenticata?
                    </h2>

                    <p className="mt-3 text-sm leading-7 text-content-muted">
                        Non preoccuparti. Inserisci l'indirizzo email
                        associato al tuo account e potrai avviare
                        la procedura di recupero.
                    </p>

                    <form onSubmit={handleSubmit} className="mt-8 space-y-5">

                        <div>
                            <label
                                htmlFor="recovery-email"
                                className="mb-2 block text-sm font-medium"
                            >
                                Indirizzo email
                            </label>

                            <div className="relative">
                                <Mail
                                    size={18}
                                    className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                                />

                                <input
                                    id="recovery-email"
                                    name="email"
                                    type="email"
                                    autoComplete="email"
                                    value={email}
                                    onChange={(event) => setEmail(event.target.value)}
                                    placeholder="nome@studio.it"
                                    required
                                    className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-4 text-sm outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                                />
                            </div>
                        </div>

                        <Button type="submit" fullWidth size="lg">
                            Richiedi recupero password
                            <ArrowRight size={17} />
                        </Button>

                    </form>
                </>
            ) : (
                <>
                    <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-500/10 text-emerald-400">
                        <CheckCircle2 size={26} />
                    </div>

                    <h2 className="text-2xl font-bold tracking-tight">
                        Richiesta acquisita
                    </h2>

                    <p className="mt-3 text-sm leading-7 text-content-muted">
                        La richiesta è stata elaborata nell'interfaccia dimostrativa.
                        L'invio effettivo dell'email di recupero sarà attivato
                        con il backend Laravel.
                    </p>

                    <div className="mt-6 rounded-control border border-white/10 bg-white/[0.03] p-4">
                        <p className="text-xs text-content-muted">
                            Indirizzo inserito
                        </p>
                        <p className="mt-1 break-all text-sm font-medium text-content">
                            {email}
                        </p>
                    </div>

                    <Link to="/login" className="mt-7 block">
                        <Button fullWidth variant="secondary">
                            Torna al login
                            <ArrowLeft size={17} />
                        </Button>
                    </Link>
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
