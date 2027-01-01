import { useState, type FormEvent } from 'react'
import axios from 'axios'
import {
    ArrowRight,
    Eye,
    EyeOff,
    LockKeyhole,
    Mail,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router'

import { Button, Card, Badge } from '../../../components/ui'
import { useAuth } from '../../../app/providers/AuthProvider'

interface ApiErrorResponse {
    message?: string
    errors?: Record<string, string[]>
}

interface LoginRedirectState {
    from?: {
        pathname?: string
        search?: string
        hash?: string
    }
}
export function LoginPage() {
    const { login } = useAuth()
    const navigate = useNavigate()
    const location = useLocation()

    const [showPassword, setShowPassword] = useState(false)
    const [message, setMessage] = useState('')
    const [hasError, setHasError] = useState(false)
    const [isSubmitting, setIsSubmitting] = useState(false)


    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()

        if (isSubmitting) {
            return
        }

        setMessage('')
        setHasError(false)

        const formData = new FormData(event.currentTarget)

        const email = String(formData.get('email') ?? '').trim()
        const password = String(formData.get('password') ?? '')
        const remember = formData.get('remember') === 'on'

        setIsSubmitting(true)

        try {
            const result = await login({
                email,
                password,
                remember,
            })

            if (result.twoFactorRequired) {
                setHasError(true)

                setMessage(
                    'Questo account richiede una verifica a due fattori. Il collegamento della schermata di autenticazione MFA sarà completato nel relativo modulo.',
                )

                return
            }

            const redirectState = location.state as LoginRedirectState | null
const requestedPath = redirectState?.from

const returnPath = requestedPath?.pathname?.startsWith('/')
    && !requestedPath.pathname.startsWith('//')
    ? `${requestedPath.pathname}${requestedPath.search ?? ''}${requestedPath.hash ?? ''}`
    : '/dashboard'

navigate(
    result.user.email_verified_at
        ? returnPath
        : '/verify-email?required=1',
    { replace: true },
)
        } catch (error: unknown) {
            setHasError(true)

            if (axios.isAxiosError<ApiErrorResponse>(error)) {
                const status = error.response?.status
                const response = error.response?.data

                const validationError = response?.errors
                    ? Object.values(response.errors).flat()[0]
                    : undefined

                if (status === 422) {
                    setMessage(
                        validationError
                        ?? response?.message
                        ?? 'Email o password non corrette.',
                    )
                } else if (status === 429) {
                    setMessage(
                        'Hai effettuato troppi tentativi di accesso. Attendi prima di riprovare.',
                    )
                } else if (status === 419) {
                    setMessage(
                        'La sessione di sicurezza è scaduta. Ricarica la pagina e riprova.',
                    )
                } else {
                    setMessage(
                        response?.message
                        ?? 'Si è verificato un problema durante l’accesso.',
                    )
                }
            } else if (error instanceof Error) {
                setMessage(error.message)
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

            <Badge variant="success" className="mb-5 w-fit">
                Secure access
            </Badge>

            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Bentornato!
            </h2>

            <p className="mt-2 text-sm leading-6 text-content-muted">
                Accedi al tuo spazio ClinicFlow per gestire lo studio.
            </p>

            <form
                onSubmit={handleSubmit}
                className="mt-8 space-y-5"
                aria-busy={isSubmitting}
            >

                {/* Email */}
                <div>
                    <label
                        htmlFor="email"
                        className="mb-2 block text-sm font-medium text-slate-200"
                    >
                        Indirizzo email
                    </label>

                    <div className="relative">
                        <Mail
                            size={18}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                        />

                        <input
                            id="email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            placeholder="nome@studio.it"
                            required
                            className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-4 text-sm text-content outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                        />
                    </div>
                </div>

                {/* Password */}
                <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                        <label
                            htmlFor="password"
                            className="text-sm font-medium text-slate-200"
                        >
                            Password
                        </label>

                        <Link
                            to="/forgot-password"
                            className="text-xs font-medium text-violet-400 transition hover:text-violet-300"
                        >
                            Password dimenticata?
                        </Link>
                    </div>

                    <div className="relative">
                        <LockKeyhole
                            size={18}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                        />

                        <input
                            id="password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            placeholder="Inserisci la password"
                            required
                            className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-12 text-sm text-content outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                        />

                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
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

                {/* Remember me */}
                <label className="flex items-center gap-2 text-xs text-content-muted">
                    <input
                        type="checkbox"
                        name="remember"
                        className="h-4 w-4 rounded accent-violet-500"
                    />
                    Ricordami
                </label>

                {/* Feedback */}
                {message && (
                    <p
                        role={hasError ? 'alert' : 'status'}
                        className={`rounded-control border p-3 text-xs leading-5 ${hasError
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
                    {isSubmitting ? 'Accesso in corso...' : 'Accedi'}
                    <ArrowRight size={17} />
                </Button>

            </form>

            <div className="my-7 border-t border-white/10" />

            <p className="text-center text-sm text-content-muted">
                Non hai ancora uno studio?
                {' '}
                <Link
                    to="/register"
                    className="font-semibold text-violet-400 hover:text-violet-300"
                >
                    Registra il tuo studio
                </Link>
            </p>

        </Card>
    )
}
