import { useState, type FormEvent } from 'react'
import axios from 'axios'
import {
    ArrowRight,
    CheckCircle2,
    Eye,
    EyeOff,
    LockKeyhole,
    LogOut,
    ShieldCheck,
    UserRound,
} from 'lucide-react'
import {
    Link,
    useSearchParams,
} from 'react-router'

import { useAuth } from '../../../app/providers/AuthProvider'
import { Badge, Button, Card } from '../../../components/ui'

import {
    acceptStaffInvitation,
    acceptStaffInvitationForAuthenticatedUser,
} from '../services/staffInvitationService'

interface ApiErrorResponse {
    message?: string
    errors?: Record<string, string[]>
}

export function AcceptInvitationPage() {
    const [searchParams] = useSearchParams()
    const { user, logout } = useAuth()

    const token = searchParams.get('token') ?? ''

    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)

    const [message, setMessage] = useState('')
    const [hasError, setHasError] = useState(false)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [isCompleted, setIsCompleted] = useState(false)

    function getErrorMessage(error: unknown): string {
        if (axios.isAxiosError<ApiErrorResponse>(error)) {
            const status = error.response?.status
            const response = error.response?.data

            const validationError = response?.errors
                ? Object.values(response.errors).flat()[0]
                : undefined

            if (status === 429) {
                return 'Hai effettuato troppi tentativi. Attendi prima di riprovare.'
            }

            if (status === 419) {
                return 'La sessione di sicurezza è scaduta. Ricarica la pagina e riprova.'
            }

            return validationError
                ?? response?.message
                ?? 'Non è stato possibile completare l’accettazione dell’invito.'
        }

        if (error instanceof Error) {
            return error.message
        }

        return 'Impossibile contattare il server Laravel.'
    }

    async function handleNewAccountSubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault()

        if (isSubmitting || !token) {
            return
        }

        setMessage('')
        setHasError(false)

        if (password !== confirmPassword) {
            setHasError(true)
            setMessage('Le password inserite non coincidono.')
            return
        }

        setIsSubmitting(true)

        try {
            await acceptStaffInvitation({
                token,
                password,
                password_confirmation: confirmPassword,
            })

            setPassword('')
            setConfirmPassword('')
            setIsCompleted(true)
            setHasError(false)

            setMessage(
                'Invito accettato! Il tuo account ClinicFlow è stato creato correttamente. Ora puoi accedere.',
            )
        } catch (error: unknown) {
            setHasError(true)
            setMessage(getErrorMessage(error))
        } finally {
            setIsSubmitting(false)
        }
    }

    async function handleExistingAccountAcceptance() {
        if (isSubmitting || !token) {
            return
        }

        setMessage('')
        setHasError(false)
        setIsSubmitting(true)

        try {
            await acceptStaffInvitationForAuthenticatedUser(token)

            setIsCompleted(true)
            setMessage(
                'Invito accettato correttamente. Ora fai parte dello studio.',
            )

            // The authenticated session remains active.
            window.location.assign('/dashboard')
        } catch (error: unknown) {
            setHasError(true)
            setMessage(getErrorMessage(error))
        } finally {
            setIsSubmitting(false)
        }
    }

    async function handleLogout() {
        setMessage('')
        setHasError(false)
        setIsSubmitting(true)

        try {
            await logout()
        } catch {
            setHasError(true)
            setMessage(
                'Non è stato possibile uscire dall’account. Riprova.',
            )
        } finally {
            setIsSubmitting(false)
        }
    }

    if (!token) {
        return (
            <Card className="w-full p-6 sm:p-9">
                <Badge variant="danger" className="mb-5 w-fit">
                    Link non valido
                </Badge>

                <h2 className="text-2xl font-bold tracking-tight">
                    Invito non disponibile
                </h2>

                <p className="mt-3 text-sm leading-6 text-content-muted">
                    Il link non contiene un codice di invito valido.
                    Controlla di aver aperto il collegamento completo
                    ricevuto via email.
                </p>

                <Link
                    to="/login"
                    className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-violet-400 hover:text-violet-300"
                >
                    Vai all'accesso
                    <ArrowRight size={16} />
                </Link>
            </Card>
        )
    }

    if (isCompleted) {
        return (
            <Card className="w-full p-6 sm:p-9">
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-300/20 bg-emerald-400/10 text-emerald-300">
                    <CheckCircle2 size={28} />
                </div>

                <Badge variant="success" className="mb-5 w-fit">
                    Invito accettato
                </Badge>

                <h2 className="text-2xl font-bold tracking-tight">
                    Benvenuto in ClinicFlow!
                </h2>

                <p className="mt-3 text-sm leading-6 text-content-muted">
                    {message}
                </p>

                {!user && (
                    <Link
                        to="/login"
                        className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/20 transition hover:brightness-110"
                    >
                        Accedi a ClinicFlow
                        <ArrowRight size={17} />
                    </Link>
                )}
            </Card>
        )
    }

    return (
        <Card className="w-full p-6 sm:p-9">
            <Badge variant="primary" className="mb-5 w-fit">
                Invito al personale
            </Badge>

            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-200/20 bg-violet-300/10 text-violet-200">
                {user
                    ? <ShieldCheck size={24} />
                    : <UserRound size={24} />}
            </div>

            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Completa il tuo ingresso
            </h2>

            <p className="mt-2 text-sm leading-6 text-content-muted">
                Sei stato invitato a collaborare con uno studio
                dentistico su ClinicFlow. Completa la procedura
                per attivare il tuo accesso.
            </p>

            {user ? (
                <div className="mt-8 space-y-5">
                    <div className="rounded-xl border border-outline bg-slate-950/30 p-4">
                        <p className="text-xs text-content-subtle">
                            Account attualmente autenticato
                        </p>

                        <p className="mt-2 text-sm font-semibold text-content">
                            {user.name}
                        </p>

                        <p className="mt-1 text-sm text-content-muted">
                            {user.email}
                        </p>
                    </div>

                    <p className="text-sm leading-6 text-content-muted">
                        Accetta l'invito utilizzando questo account.
                        L'indirizzo email deve corrispondere a quello
                        a cui è stato inviato l'invito.
                    </p>

                    {message && (
                        <p
                            role={hasError ? 'alert' : 'status'}
                            className={`rounded-control border p-3 text-xs leading-5 ${
                                hasError
                                    ? 'border-rose-400/20 bg-rose-500/10 text-rose-300'
                                    : 'border-cyan-400/20 bg-cyan-500/10 text-cyan-200'
                            }`}
                        >
                            {message}
                        </p>
                    )}

                    <Button
                        type="button"
                        fullWidth
                        size="lg"
                        disabled={isSubmitting}
                        onClick={handleExistingAccountAcceptance}
                    >
                        {isSubmitting
                            ? 'Accettazione in corso...'
                            : 'Accetta invito'}
                        <ArrowRight size={17} />
                    </Button>

                    <Button
                        type="button"
                        variant="secondary"
                        fullWidth
                        disabled={isSubmitting}
                        onClick={handleLogout}
                    >
                        <LogOut size={16} />
                        Esci e utilizza un altro account
                    </Button>
                </div>
            ) : (
                <form
                    onSubmit={handleNewAccountSubmit}
                    className="mt-8 space-y-5"
                    aria-busy={isSubmitting}
                >
                    <div className="rounded-xl border border-cyan-300/15 bg-cyan-300/5 p-4">
                        <div className="flex items-start gap-3">
                            <ShieldCheck
                                size={19}
                                className="mt-0.5 shrink-0 text-cyan-200"
                            />

                            <p className="text-xs leading-5 text-content-muted">
                                Il tuo account sarà creato dopo
                                l'accettazione dell'invito. Potrai
                                accedere utilizzando la password che
                                stai per impostare.
                            </p>
                        </div>
                    </div>

                    <div>
                        <label
                            htmlFor="invitation-password"
                            className="mb-2 block text-sm font-medium"
                        >
                            Crea una password
                        </label>

                        <div className="relative">
                            <LockKeyhole
                                size={18}
                                className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                            />

                            <input
                                id="invitation-password"
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(event) =>
                                    setPassword(event.target.value)
                                }
                                autoComplete="new-password"
                                placeholder="Inserisci una password"
                                required
                                className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-12 text-sm text-content outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                            />

                            <button
                                type="button"
                                onClick={() =>
                                    setShowPassword(!showPassword)
                                }
                                aria-label={
                                    showPassword
                                        ? 'Nascondi password'
                                        : 'Mostra password'
                                }
                                aria-pressed={showPassword}
                                className="absolute right-4 top-1/2 -translate-y-1/2 text-content-subtle transition hover:text-white"
                            >
                                {showPassword
                                    ? <EyeOff size={18} />
                                    : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    <div>
                        <label
                            htmlFor="invitation-password-confirmation"
                            className="mb-2 block text-sm font-medium"
                        >
                            Conferma password
                        </label>

                        <div className="relative">
                            <LockKeyhole
                                size={18}
                                className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                            />

                            <input
                                id="invitation-password-confirmation"
                                name="password_confirmation"
                                type={showPassword ? 'text' : 'password'}
                                value={confirmPassword}
                                onChange={(event) =>
                                    setConfirmPassword(event.target.value)
                                }
                                autoComplete="new-password"
                                placeholder="Ripeti la password"
                                required
                                className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-4 text-sm text-content outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                            />
                        </div>
                    </div>

                    {message && (
                        <p
                            role={hasError ? 'alert' : 'status'}
                            className={`rounded-control border p-3 text-xs leading-5 ${
                                hasError
                                    ? 'border-rose-400/20 bg-rose-500/10 text-rose-300'
                                    : 'border-cyan-400/20 bg-cyan-500/10 text-cyan-200'
                            }`}
                        >
                            {message}
                        </p>
                    )}

                    <Button
                        type="submit"
                        fullWidth
                        size="lg"
                        disabled={isSubmitting}
                    >
                        {isSubmitting
                            ? 'Creazione account in corso...'
                            : 'Accetta invito e crea account'}
                        <ArrowRight size={17} />
                    </Button>

                    <p className="text-center text-sm text-content-muted">
                        Hai già un account ClinicFlow?
                        {' '}
                        <Link
                            to="/login"
                            state={{
                                from: {
                                    pathname: '/accept-invitation',
                                    search: `?token=${encodeURIComponent(token)}`,
                                },
                            }}
                            className="font-semibold text-violet-400 transition hover:text-violet-300"
                        >
                            Accedi
                        </Link>
                    </p>
                </form>
            )}
        </Card>
    )
}