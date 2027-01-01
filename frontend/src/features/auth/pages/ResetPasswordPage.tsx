
import { useState, type FormEvent } from 'react'
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    Eye,
    EyeOff,
    LockKeyhole,
    ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router'

import { Badge, Button, Card } from '../../../components/ui'

export function ResetPasswordPage() {
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [message, setMessage] = useState('')
    const [isSuccess, setIsSuccess] = useState(false)

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        if (password.length < 8) {
            setIsSuccess(false)
            setMessage('La password deve contenere almeno 8 caratteri.')
            return
        }

        if (password !== confirmPassword) {
            setIsSuccess(false)
            setMessage('Le password inserite non coincidono.')
            return
        }

        setIsSuccess(true)
        setMessage(
            'La nuova password ha superato i controlli del modulo. Il salvataggio effettivo sarà attivato con Laravel.',
        )
    }

    return (
        <Card className="w-full p-6 sm:p-9">

            {!isSuccess ? (
                <>
                    <Badge variant="primary" className="mb-5 w-fit">
                        Sicurezza account
                    </Badge>

                    <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                        <ShieldCheck size={26} />
                    </div>

                    <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                        Crea una nuova password
                    </h2>

                    <p className="mt-3 text-sm leading-7 text-content-muted">
                        Scegli una nuova password per il tuo account ClinicFlow.
                        Ti consigliamo di utilizzare una password robusta e
                        non utilizzata su altri servizi.
                    </p>

                    <form onSubmit={handleSubmit} className="mt-8 space-y-5">

                        {/* New password */}
                        <div>
                            <label
                                htmlFor="new-password"
                                className="mb-2 block text-sm font-medium"
                            >
                                Nuova password
                            </label>

                            <div className="relative">
                                <LockKeyhole
                                    size={18}
                                    className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                                />

                                <input
                                    id="new-password"
                                    name="password"
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(event) => {
                                        setPassword(event.target.value)
                                        setMessage('')
                                    }}
                                    autoComplete="new-password"
                                    placeholder="Inserisci la nuova password"
                                    minLength={8}
                                    required
                                    className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-12 text-sm outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                                />

                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                                    aria-pressed={showPassword}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-content-subtle transition hover:text-white"
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>

                            <p className="mt-2 text-xs text-content-subtle">
                                Utilizza almeno 8 caratteri.
                            </p>
                        </div>

                        {/* Confirm password */}
                        <div>
                            <label
                                htmlFor="confirm-new-password"
                                className="mb-2 block text-sm font-medium"
                            >
                                Conferma nuova password
                            </label>

                            <div className="relative">
                                <LockKeyhole
                                    size={18}
                                    className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                                />

                                <input
                                    id="confirm-new-password"
                                    name="passwordConfirmation"
                                    type={showPassword ? 'text' : 'password'}
                                    value={confirmPassword}
                                    onChange={(event) => {
                                        setConfirmPassword(event.target.value)
                                        setMessage('')
                                    }}
                                    autoComplete="new-password"
                                    placeholder="Ripeti la nuova password"
                                    required
                                    className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-4 text-sm outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                                />
                            </div>
                        </div>

                        {/* Feedback */}
                        {message && (
                            <p
                                role="alert"
                                className="rounded-control border border-rose-400/20 bg-rose-500/10 p-3 text-xs leading-5 text-rose-300"
                            >
                                {message}
                            </p>
                        )}

                        <Button type="submit" fullWidth size="lg">
                            Reimposta password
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
                        Controlli superati!
                    </h2>

                    <p className="mt-3 text-sm leading-7 text-content-muted">
                        La nuova password ha superato i controlli locali.
                        Il salvataggio effettivo e la verifica del collegamento
                        di recupero saranno gestiti dal backend Laravel.
                    </p>

                    <div className="mt-7">
                        <Link to="/login">
                            <Button fullWidth>
                                Torna al login
                                <ArrowRight size={17} />
                            </Button>
                        </Link>
                    </div>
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
