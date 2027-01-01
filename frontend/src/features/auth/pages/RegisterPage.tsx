
import { useState, type FormEvent } from 'react'
import axios from 'axios'
import {
    ArrowRight,
    Building2,
    Eye,
    EyeOff,
    LockKeyhole,
    Mail,
    UserRound,
} from 'lucide-react'
import { Link } from 'react-router'

import { Badge, Button, Card } from '../../../components/ui'
import { registerUser } from '../services/authService'

interface ApiErrorResponse {
    message?: string
    errors?: Record<string, string[]>
}

export function RegisterPage() {
    const [showPassword, setShowPassword] = useState(false)
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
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

        if (password !== confirmPassword) {
            setHasError(true)
            setMessage('Le password inserite non coincidono.')
            return
        }

        const formData = new FormData(event.currentTarget)

        const payload = {
            clinicName: String(formData.get('clinicName') ?? '').trim(),
            ownerName: String(formData.get('ownerName') ?? '').trim(),
            email: String(formData.get('email') ?? '').trim(),
            password,
            password_confirmation: confirmPassword,
            termsAccepted: formData.get('termsAccepted') === 'on',
        }

        setIsSubmitting(true)

        try {
            await registerUser(payload)

            setHasError(false)
            setPassword('')
            setConfirmPassword('')

            setMessage(
                'Registrazione completata. L’account è stato creato: verifica il tuo indirizzo email per completare l’attivazione.',
            )
        } catch (error: unknown) {
            setHasError(true)

            if (axios.isAxiosError<ApiErrorResponse>(error)) {
                const response = error.response?.data

                const firstValidationError = response?.errors
                    ? Object.values(response.errors).flat()[0]
                    : undefined

                setMessage(
                    firstValidationError
                    ?? response?.message
                    ?? 'Si è verificato un errore durante la registrazione. Riprova.',
                )
            } else {
                setMessage(
                    'Impossibile contattare il server. Controlla che Laravel sia in esecuzione.',
                )
            }
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <Card className="w-full p-6 sm:p-8">

            <Badge variant="primary" className="mb-5 w-fit">
                Nuovo studio
            </Badge>

            <h2 className="text-2xl font-bold tracking-tight">
                Registra il tuo studio
            </h2>

            <p className="mt-2 text-sm leading-6 text-content-muted">
                Crea il tuo spazio ClinicFlow e inizia a organizzare
                le attività del tuo studio dentistico.
            </p>

            <form
                onSubmit={handleSubmit}
                className="mt-7 space-y-4"
                aria-busy={isSubmitting}
            >

                {/* Studio name */}
                <div>
                    <label htmlFor="clinic-name" className="mb-2 block text-sm font-medium">
                        Nome dello studio
                    </label>

                    <div className="relative">
                        <Building2
                            size={18}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                        />

                        <input
                            id="clinic-name"
                            name="clinicName"
                            type="text"
                            placeholder="Studio Dentistico Rossi"
                            autoComplete="organization"
                            maxLength={150}
                            required
                            className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-4 text-sm outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                        />
                    </div>
                </div>

                {/* Owner name */}
                <div>
                    <label htmlFor="owner-name" className="mb-2 block text-sm font-medium">
                        Nome e cognome del titolare
                    </label>

                    <div className="relative">
                        <UserRound
                            size={18}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                        />

                        <input
                            id="owner-name"
                            name="ownerName"
                            type="text"
                            placeholder="Mario Rossi"
                            autoComplete="name"
                            maxLength={255}
                            required
                            className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-4 text-sm outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                        />
                    </div>
                </div>

                {/* Email */}
                <div>
                    <label htmlFor="register-email" className="mb-2 block text-sm font-medium">
                        Email aziendale
                    </label>

                    <div className="relative">
                        <Mail
                            size={18}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                        />

                        <input
                            id="register-email"
                            name="email"
                            type="email"
                            placeholder="nome@studio.it"
                            autoComplete="email"
                            required
                            className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-4 text-sm outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                        />
                    </div>
                </div>

                {/* Password */}
                <div>
                    <label htmlFor="register-password" className="mb-2 block text-sm font-medium">
                        Password
                    </label>

                    <div className="relative">
                        <LockKeyhole
                            size={18}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                        />

                        <input
                            id="register-password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            autoComplete="new-password"
                            placeholder="Crea una password"
                            required
                            className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-12 text-sm outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                        />

                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-content-subtle hover:text-white"
                        >
                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                    </div>
                </div>

                {/* Confirm password */}
                <div>
                    <label htmlFor="confirm-password" className="mb-2 block text-sm font-medium">
                        Conferma password
                    </label>

                    <div className="relative">
                        <LockKeyhole
                            size={18}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-content-subtle"
                        />

                        <input
                            id="confirm-password"
                            name="password_confirmation"
                            type={showPassword ? 'text' : 'password'}
                            value={confirmPassword}
                            onChange={(event) => setConfirmPassword(event.target.value)}
                            autoComplete="new-password"
                            placeholder="Ripeti la password"
                            required
                            className="w-full rounded-control border border-outline bg-slate-950/40 py-3.5 pl-11 pr-12 text-sm outline-none transition placeholder:text-content-subtle focus:border-brand/70 focus:ring-4 focus:ring-brand/10"
                        />
                    </div>
                </div>

                {/* Terms */}
                <div className="flex items-start gap-3 pt-1">
                    <input
                        id="terms"
                        name="termsAccepted"
                        type="checkbox"
                        required
                        className="mt-1 h-4 w-4 shrink-0 accent-violet-500"
                    />

                    <label htmlFor="terms" className="text-xs leading-5 text-content-muted">
                        Accetto i Termini di servizio e dichiaro di aver letto
                        l'Informativa sulla privacy.
                    </label>
                </div>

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

                <Button type="submit" fullWidth size="lg">
                    {isSubmitting ? 'Creazione in corso...' : 'Crea il mio studio'}
                    <ArrowRight size={17} />
                </Button>

            </form>

            <div className="my-6 border-t border-white/10" />

            <p className="text-center text-sm text-content-muted">
                Hai già un account?
                {' '}
                <Link
                    to="/login"
                    className="font-semibold text-violet-400 hover:text-violet-300"
                >
                    Accedi
                </Link>
            </p>

        </Card>
    )
}
