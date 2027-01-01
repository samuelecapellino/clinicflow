import { useEffect, useRef, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import {
    CheckCircle2,
    Clock3,
    FilePlus2,
    Plus,
    Save,
    UserRound,
    X,
} from 'lucide-react'

import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'
import { Badge } from '../../../components/ui/badge'

import { getCalendar } from '../../calendar/services/calendarServices'
import { updatePatientTreatment } from '../../clinical-records/services/clinicalService'

import { getTreatments } from '../services/treatmentService'
import {
    createTreatmentPlan,
    getTreatmentPlans,
    updateTreatmentPlan,
} from '../services/treatmentPlanService'

import type { CalendarDentist } from '../../calendar/types/calendar'
import type { TreatmentCatalogItem } from '../types/treatment'
import type {
    TreatmentPlan,
    TreatmentPlanItem,
    TreatmentPlanPayload,
    TreatmentPlanStatus,
} from '../types/treatmentPlan'

interface TreatmentPlansPanelProps {
    patientId: number
}

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

interface DraftPlanItem {
    key: number
    treatment_id: string
    quantity: string
    planned_date: string
    description: string
    clinical_notes: string
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

const planStatusLabels: Record<TreatmentPlanStatus, string> = {
    draft: 'Bozza',
    proposed: 'Proposto',
    approved: 'Approvato',
    in_progress: 'In corso',
    completed: 'Completato',
    cancelled: 'Annullato',
    on_hold: 'In pausa',
}

const planStatusVariants: Record<
    TreatmentPlanStatus,
    'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info'
> = {
    draft: 'neutral',
    proposed: 'info',
    approved: 'primary',
    in_progress: 'warning',
    completed: 'success',
    cancelled: 'danger',
    on_hold: 'warning',
}

const itemStatusLabels: Record<TreatmentPlanItem['status'], string> = {
    planned: 'Da eseguire',
    approved: 'Approvato',
    in_progress: 'In corso',
    completed: 'Completato',
    cancelled: 'Annullato',
    on_hold: 'In pausa',
}

const itemStatusVariants: Record<
    TreatmentPlanItem['status'],
    'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info'
> = {
    planned: 'info',
    approved: 'primary',
    in_progress: 'warning',
    completed: 'success',
    cancelled: 'danger',
    on_hold: 'warning',
}

const planTransitions: Record<
    TreatmentPlanStatus,
    TreatmentPlanStatus[]
> = {
    draft: ['proposed', 'cancelled'],
    proposed: ['approved', 'cancelled'],
    approved: ['in_progress', 'on_hold', 'cancelled'],
    in_progress: ['completed', 'on_hold'],
    on_hold: ['approved', 'in_progress', 'cancelled'],
    completed: [],
    cancelled: [],
}

const itemTransitions: Record<
    TreatmentPlanItem['status'],
    TreatmentPlanItem['status'][]
> = {
    planned: ['approved', 'cancelled', 'on_hold'],
    approved: ['in_progress', 'cancelled', 'on_hold'],
    in_progress: ['completed', 'on_hold'],
    on_hold: ['planned', 'approved', 'in_progress', 'cancelled'],
    completed: [],
    cancelled: [],
}

function createEmptyItem(key: number): DraftPlanItem {
    return {
        key,
        treatment_id: '',
        quantity: '1',
        planned_date: '',
        description: '',
        clinical_notes: '',
    }
}

function getTodayDate(): string {
    const today = new Date()
    const year = today.getFullYear()
    const month = String(today.getMonth() + 1).padStart(2, '0')
    const day = String(today.getDate()).padStart(2, '0')

    return `${year}-${month}-${day}`
}

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        const status = error.response?.status

        const validationMessage = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()[0]

        if (status === 403) {
            return 'Il tuo ruolo non dispone dei permessi necessari per questa operazione.'
        }

        if (status === 404) {
            return 'Il piano o il paziente richiesto non è disponibile.'
        }

        return (
            validationMessage
            ?? error.response?.data?.message
            ?? 'Non è stato possibile completare l’operazione.'
        )
    }

    return error instanceof Error
        ? error.message
        : 'Si è verificato un errore imprevisto.'
}

function formatPrice(value: string | number): string {
    return new Intl.NumberFormat('it-IT', {
        style: 'currency',
        currency: 'EUR',
    }).format(Number(value))
}

function formatDate(value: string | null): string {
    if (!value) {
        return 'Non programmata'
    }

    return new Intl.DateTimeFormat('it-IT', {
        dateStyle: 'medium',
    }).format(
        new Date(
            value.length === 10
                ? `${value}T12:00:00`
                : value,
        ),
    )
}

export function TreatmentPlansPanel({
    patientId,
}: TreatmentPlansPanelProps) {
    const [plans, setPlans] = useState<TreatmentPlan[]>([])
    const [catalogItems, setCatalogItems] =
        useState<TreatmentCatalogItem[]>([])
    const [dentists, setDentists] = useState<CalendarDentist[]>([])

    const [loading, setLoading] = useState(true)
    const [loadingOptions, setLoadingOptions] = useState(false)
    const [saving, setSaving] = useState(false)
    const [savingPlanId, setSavingPlanId] =
        useState<number | null>(null)
    const [savingItemId, setSavingItemId] =
        useState<number | null>(null)

    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)
    const [refreshKey, setRefreshKey] = useState(0)

    const [showForm, setShowForm] = useState(false)
    const [title, setTitle] = useState('')
    const [notes, setNotes] = useState('')
    const [dentistId, setDentistId] = useState('')

    const nextItemKey = useRef(2)

    const [draftItems, setDraftItems] = useState<DraftPlanItem[]>([
        createEmptyItem(1),
    ])

    useEffect(() => {
        let active = true

        async function loadPlans() {
            setLoading(true)
            setError(null)

            try {
                const response = await getTreatmentPlans(patientId)

                if (active) {
                    setPlans(response.data)
                }
            } catch (requestError: unknown) {
                if (active) {
                    setError(getErrorMessage(requestError))
                }
            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        void loadPlans()

        return () => {
            active = false
        }
    }, [patientId, refreshKey])

    function refreshPlans() {
        setRefreshKey((current) => current + 1)
    }

    function resetForm() {
        setTitle('')
        setNotes('')
        setDentistId('')
        setDraftItems([
            createEmptyItem(nextItemKey.current++),
        ])
        setShowForm(false)
    }

    async function openCreateForm() {
        setError(null)
        setSuccess(null)
        setLoadingOptions(true)

        try {
            const today = getTodayDate()

            const [catalogResponse, calendarResponse] =
                await Promise.all([
                    getTreatments({
                        status: 'active',
                        per_page: 100,
                        page: 1,
                    }),
                    getCalendar({
                        from: today,
                        to: today,
                    }),
                ])

            setCatalogItems(catalogResponse.data)
            setDentists(calendarResponse.dentists)

            setTitle('')
            setNotes('')
            setDentistId('')
            setDraftItems([
                createEmptyItem(nextItemKey.current++),
            ])

            setShowForm(true)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setLoadingOptions(false)
        }
    }

    function updateDraftItem(
        key: number,
        updates: Partial<DraftPlanItem>,
    ) {
        setDraftItems((current) =>
            current.map((item) =>
                item.key === key
                    ? { ...item, ...updates }
                    : item,
            ),
        )
    }

    function addDraftItem() {
        setDraftItems((current) => [
            ...current,
            createEmptyItem(nextItemKey.current++),
        ])
    }

    function removeDraftItem(key: number) {
        setDraftItems((current) =>
            current.filter((item) => item.key !== key),
        )
    }

    const draftTotals = draftItems.reduce(
        (totals, item) => {
            const selectedTreatment = catalogItems.find(
                (catalogItem) =>
                    catalogItem.id === Number(item.treatment_id),
            )

            if (!selectedTreatment) {
                return totals
            }

            const quantity = Math.max(1, Number(item.quantity) || 1)

            return {
                duration:
                    totals.duration
                    + selectedTreatment.duration_minutes * quantity,
                price:
                    totals.price
                    + Number(selectedTreatment.price) * quantity,
            }
        },
        {
            duration: 0,
            price: 0,
        },
    )

    async function handleCreatePlan(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault()

        setSaving(true)
        setError(null)
        setSuccess(null)

        const payload: TreatmentPlanPayload = {
            title: title.trim(),
            dentist_id: dentistId
                ? Number(dentistId)
                : null,
            notes: notes.trim() || null,
            items: draftItems.map((item) => ({
                treatment_id: Number(item.treatment_id),
                quantity: Number(item.quantity),
                planned_date: item.planned_date || null,
                description: item.description.trim() || null,
                clinical_notes: item.clinical_notes.trim() || null,
            })),
        }

        try {
            await createTreatmentPlan(patientId, payload)

            resetForm()
            setSuccess('Piano terapeutico creato correttamente.')
            refreshPlans()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSaving(false)
        }
    }

    async function changePlanStatus(
        plan: TreatmentPlan,
        status: TreatmentPlanStatus,
    ) {
        setSavingPlanId(plan.id)
        setError(null)
        setSuccess(null)

        try {
            await updateTreatmentPlan(
                patientId,
                plan.id,
                { status },
            )

            setSuccess(
                `Stato del piano ${plan.plan_number} aggiornato.`,
            )

            refreshPlans()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSavingPlanId(null)
        }
    }

    async function changeItemStatus(
        item: TreatmentPlanItem,
        status: TreatmentPlanItem['status'],
    ) {
        setSavingItemId(item.id)
        setError(null)
        setSuccess(null)

        try {
            await updatePatientTreatment(
                patientId,
                item.id,
                { status },
            )

            setSuccess(
                `Stato della prestazione "${item.name}" aggiornato.`,
            )

            refreshPlans()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSavingItemId(null)
        }
    }

    return (
        <section className="space-y-4 rounded-2xl border border-violet-300/15 bg-gradient-to-br from-violet-400/[0.055] via-transparent to-cyan-400/[0.035] p-4 sm:p-5">

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-300/20 bg-violet-400/10 text-violet-200">
                        <FilePlus2 size={19} />
                    </div>

                    <div className="min-w-0">
                        <h4 className="text-sm font-bold text-content">
                            Piani terapeutici
                        </h4>

                        <p className="mt-1 text-xs text-content-subtle">
                            Percorsi composti da più prestazioni e monitoraggio dell'avanzamento.
                        </p>
                    </div>
                </div>

                <Button
                    type="button"
                    size="sm"
                    onClick={() => void openCreateForm()}
                    disabled={loadingOptions}
                >
                    <Plus size={14} />
                    {loadingOptions
                        ? 'Caricamento...'
                        : 'Nuovo piano'
                    }
                </Button>
            </div>

            {error && (
                <div
                    role="alert"
                    className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-3 text-xs leading-5 text-rose-200"
                >
                    {error}
                </div>
            )}

            {success && (
                <div
                    role="status"
                    className="rounded-xl border border-emerald-300/20 bg-emerald-400/10 p-3 text-xs leading-5 text-emerald-200"
                >
                    {success}
                </div>
            )}

            {showForm && (
                <Card className="space-y-5 border border-violet-300/20 bg-white/[0.035] p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h5 className="text-sm font-bold text-content">
                                Nuovo piano terapeutico
                            </h5>

                            <p className="mt-1 text-xs text-content-subtle">
                                Aggiungi le prestazioni che compongono il percorso.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={resetForm}
                            aria-label="Chiudi form"
                            className="rounded-lg p-2 text-content-muted transition hover:bg-white/10 hover:text-content"
                        >
                            <X size={17} />
                        </button>
                    </div>

                    {catalogItems.length === 0 && (
                        <div className="rounded-xl border border-amber-300/20 bg-amber-400/10 p-3 text-xs leading-5 text-amber-200">
                            Non sono disponibili prestazioni attive nel catalogo.
                            Prima di creare un piano, verifica il catalogo dello studio.
                        </div>
                    )}

                    <form
                        onSubmit={handleCreatePlan}
                        className="space-y-5"
                    >
                        <div className="grid gap-4 sm:grid-cols-2">
                            <label className="space-y-1.5 sm:col-span-2">
                                <span className="text-xs font-medium text-content-muted">
                                    Titolo del piano *
                                </span>

                                <input
                                    required
                                    maxLength={150}
                                    value={title}
                                    onChange={(event) => setTitle(event.target.value)}
                                    placeholder="Es. Piano di riabilitazione"
                                    className={inputClass}
                                />
                            </label>

                            <label className="space-y-1.5 sm:col-span-2">
                                <span className="text-xs font-medium text-content-muted">
                                    Professionista responsabile
                                </span>

                                <select
                                    className={inputClass}
                                    value={dentistId}
                                    onChange={(event) => setDentistId(event.target.value)}
                                >
                                    <option value="">
                                        Automatico / non specificato
                                    </option>

                                    {dentists.map((dentist) => (
                                        <option
                                            key={dentist.id}
                                            value={dentist.id}
                                        >
                                            {dentist.name}
                                            {dentist.specialization
                                                ? ` · ${dentist.specialization}`
                                                : ''
                                            }
                                        </option>
                                    ))}
                                </select>

                                <span className="block text-[10px] leading-4 text-content-subtle">
                                    Dentisti e igienisti vengono associati dal server al proprio profilo professionale.
                                </span>
                            </label>

                            <label className="space-y-1.5 sm:col-span-2">
                                <span className="text-xs font-medium text-content-muted">
                                    Note del piano
                                </span>

                                <textarea
                                    rows={3}
                                    maxLength={20000}
                                    value={notes}
                                    onChange={(event) => setNotes(event.target.value)}
                                    placeholder="Note e informazioni generali del piano..."
                                    className={`${inputClass} min-h-20 resize-y`}
                                />
                            </label>
                        </div>

                        <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                                <div>
                                    <h6 className="text-xs font-bold text-violet-200">
                                        Prestazioni del piano
                                    </h6>

                                    <p className="mt-1 text-[10px] text-content-subtle">
                                        Ogni prestazione mantiene il proprio stato e il proprio prezzo fotografato.
                                    </p>
                                </div>

                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={addDraftItem}
                                    disabled={draftItems.length >= 30}
                                >
                                    <Plus size={13} />
                                    Aggiungi prestazione
                                </Button>
                            </div>

                            {draftItems.map((item, index) => {
                                const selectedTreatment = catalogItems.find(
                                    (catalogItem) =>
                                        catalogItem.id === Number(item.treatment_id),
                                )

                                const quantity = Math.max(
                                    1,
                                    Number(item.quantity) || 1,
                                )

                                return (
                                    <div
                                        key={item.key}
                                        className="space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-3 sm:p-4"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-xs font-semibold text-content">
                                                Prestazione {index + 1}
                                            </p>

                                            {draftItems.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => removeDraftItem(item.key)}
                                                    className="rounded-lg px-2 py-1 text-[10px] text-rose-200 transition hover:bg-rose-400/10"
                                                >
                                                    Rimuovi
                                                </button>
                                            )}
                                        </div>

                                        <label className="block space-y-1.5">
                                            <span className="text-xs text-content-muted">
                                                Prestazione *
                                            </span>

                                            <select
                                                required
                                                className={inputClass}
                                                value={item.treatment_id}
                                                onChange={(event) => updateDraftItem(
                                                    item.key,
                                                    { treatment_id: event.target.value },
                                                )}
                                            >
                                                <option value="">
                                                    Seleziona dal catalogo
                                                </option>

                                                {catalogItems.map((catalogItem) => (
                                                    <option
                                                        key={catalogItem.id}
                                                        value={catalogItem.id}
                                                    >
                                                        {catalogItem.code}
                                                        {' · '}
                                                        {catalogItem.name}
                                                        {' · '}
                                                        {formatPrice(catalogItem.price)}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <label className="space-y-1.5">
                                                <span className="text-xs text-content-muted">
                                                    Quantità *
                                                </span>

                                                <input
                                                    required
                                                    type="number"
                                                    min="1"
                                                    max="50"
                                                    className={inputClass}
                                                    value={item.quantity}
                                                    onChange={(event) => updateDraftItem(
                                                        item.key,
                                                        { quantity: event.target.value },
                                                    )}
                                                />
                                            </label>

                                            <label className="space-y-1.5">
                                                <span className="text-xs text-content-muted">
                                                    Data prevista
                                                </span>

                                                <input
                                                    type="date"
                                                    className={inputClass}
                                                    value={item.planned_date}
                                                    onChange={(event) => updateDraftItem(
                                                        item.key,
                                                        { planned_date: event.target.value },
                                                    )}
                                                />
                                            </label>
                                        </div>

                                        <label className="block space-y-1.5">
                                            <span className="text-xs text-content-muted">
                                                Descrizione
                                            </span>

                                            <textarea
                                                rows={2}
                                                maxLength={5000}
                                                className={`${inputClass} min-h-16 resize-y`}
                                                value={item.description}
                                                onChange={(event) => updateDraftItem(
                                                    item.key,
                                                    { description: event.target.value },
                                                )}
                                                placeholder="Descrizione della prestazione..."
                                            />
                                        </label>

                                        <label className="block space-y-1.5">
                                            <span className="text-xs text-content-muted">
                                                Note cliniche
                                            </span>

                                            <textarea
                                                rows={2}
                                                maxLength={20000}
                                                className={`${inputClass} min-h-16 resize-y`}
                                                value={item.clinical_notes}
                                                onChange={(event) => updateDraftItem(
                                                    item.key,
                                                    { clinical_notes: event.target.value },
                                                )}
                                                placeholder="Annotazioni relative alla prestazione..."
                                            />
                                        </label>

                                        {selectedTreatment && (
                                            <div className="grid grid-cols-2 gap-3 rounded-lg border border-violet-300/10 bg-violet-400/[0.045] p-3">
                                                <div>
                                                    <p className="text-[10px] text-content-subtle">
                                                        Durata prevista
                                                    </p>

                                                    <p className="mt-1 text-sm font-semibold text-content">
                                                        {selectedTreatment.duration_minutes * quantity} min
                                                    </p>
                                                </div>

                                                <div>
                                                    <p className="text-[10px] text-content-subtle">
                                                        Totale prestazione
                                                    </p>

                                                    <p className="mt-1 text-sm font-bold text-cyan-200">
                                                        {formatPrice(
                                                            Number(selectedTreatment.price) * quantity,
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                        </div>

                        <div className="grid gap-3 rounded-xl border border-cyan-300/15 bg-cyan-400/[0.045] p-4 sm:grid-cols-2">
                            <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                    Durata complessiva
                                </p>

                                <p className="mt-1 text-xl font-bold text-content">
                                    {draftTotals.duration} min
                                </p>
                            </div>

                            <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                    Valore complessivo
                                </p>

                                <p className="mt-1 text-xl font-bold text-cyan-200">
                                    {formatPrice(draftTotals.price)}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:justify-end">
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={resetForm}
                                disabled={saving}
                            >
                                Annulla
                            </Button>

                            <Button
                                type="submit"
                                disabled={
                                    saving
                                    || catalogItems.length === 0
                                    || draftItems.some((item) => !item.treatment_id)
                                }
                            >
                                <Save size={14} />
                                {saving ? 'Creazione...' : 'Crea piano terapeutico'}
                            </Button>
                        </div>
                    </form>
                </Card>
            )}

            {loading ? (
                <div className="flex min-h-28 items-center justify-center rounded-xl border border-white/10 bg-white/[0.025]">
                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />
                </div>
            ) : plans.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline p-7 text-center">
                    <FilePlus2
                        size={25}
                        className="mx-auto text-content-subtle"
                    />

                    <p className="mt-3 text-sm font-semibold text-content">
                        Nessun piano terapeutico
                    </p>

                    <p className="mt-1 text-xs leading-5 text-content-subtle">
                        I piani creati per questo paziente appariranno qui.
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    {plans.map((plan) => {
                        const totalPrice = plan.items.reduce(
                            (total, item) =>
                                total + Number(item.total_price),
                            0,
                        )

                        const totalDuration = plan.items.reduce(
                            (total, item) =>
                                total + item.duration_minutes,
                            0,
                        )

                        const allowedPlanStatuses =
                            planTransitions[plan.status].filter(
                                (status) =>
                                    status !== 'completed'
                                    || (
                                        plan.items.length > 0
                                        && plan.items.every(
                                            (item) => item.status === 'completed',
                                        )
                                    ),
                            )

                        return (
                            <Card
                                key={plan.id}
                                className="space-y-4 p-4 sm:p-5"
                            >
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h5 className="text-sm font-bold text-content">
                                                {plan.title}
                                            </h5>

                                            <Badge
                                                variant={planStatusVariants[plan.status]}
                                            >
                                                {planStatusLabels[plan.status]}
                                            </Badge>
                                        </div>

                                        <p className="mt-1 text-[10px] text-content-subtle">
                                            {plan.plan_number}
                                            {' · '}
                                            Creato il {formatDate(plan.created_at)}
                                        </p>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        {allowedPlanStatuses.map((status) => (
                                            <Button
                                                key={status}
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                disabled={savingPlanId === plan.id}
                                                onClick={() => void changePlanStatus(plan, status)}
                                            >
                                                {savingPlanId === plan.id
                                                    ? 'Attendere...'
                                                    : planStatusLabels[status]
                                                }
                                            </Button>
                                        ))}
                                    </div>
                                </div>

                                {plan.notes && (
                                    <p className="whitespace-pre-wrap rounded-lg border border-white/10 bg-white/[0.025] p-3 text-xs leading-5 text-content-muted">
                                        {plan.notes}
                                    </p>
                                )}

                                <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3 sm:grid-cols-3">
                                    <div>
                                        <p className="text-[10px] text-content-subtle">
                                            Prestazioni
                                        </p>

                                        <p className="mt-1 text-lg font-bold text-content">
                                            {plan.items.length}
                                        </p>
                                    </div>

                                    <div>
                                        <p className="text-[10px] text-content-subtle">
                                            Durata totale
                                        </p>

                                        <p className="mt-1 text-lg font-bold text-content">
                                            {totalDuration} min
                                        </p>
                                    </div>

                                    <div className="col-span-2 sm:col-span-1">
                                        <p className="text-[10px] text-content-subtle">
                                            Valore piano
                                        </p>

                                        <p className="mt-1 text-lg font-bold text-cyan-200">
                                            {formatPrice(totalPrice)}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-content-subtle">
                                    <span className="inline-flex items-center gap-1.5">
                                        <UserRound size={13} />
                                        {plan.dentist_name || 'Professionista non assegnato'}
                                    </span>

                                    {plan.started_at && (
                                        <span className="inline-flex items-center gap-1.5">
                                            <Clock3 size={13} />
                                            Inizio: {formatDate(plan.started_at)}
                                        </span>
                                    )}

                                    {plan.completed_at && (
                                        <span className="inline-flex items-center gap-1.5">
                                            <CheckCircle2 size={13} />
                                            Fine: {formatDate(plan.completed_at)}
                                        </span>
                                    )}
                                </div>

                                <div className="space-y-3 border-t border-white/10 pt-4">
                                    <p className="text-xs font-bold text-violet-200">
                                        Avanzamento prestazioni
                                    </p>

                                    {plan.items.map((item) => (
                                        <div
                                            key={item.id}
                                            className="rounded-xl border border-white/10 bg-white/[0.025] p-3"
                                        >
                                            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <h6 className="text-xs font-semibold text-content">
                                                            {item.position}. {item.name}
                                                        </h6>

                                                        <Badge
                                                            variant={itemStatusVariants[item.status]}
                                                        >
                                                            {itemStatusLabels[item.status]}
                                                        </Badge>
                                                    </div>

                                                    {item.catalog_code && (
                                                        <p className="mt-1 text-[10px] text-content-subtle">
                                                            Codice: {item.catalog_code}
                                                        </p>
                                                    )}

                                                    {item.description && (
                                                        <p className="mt-2 text-xs leading-5 text-content-muted">
                                                            {item.description}
                                                        </p>
                                                    )}
                                                </div>

                                                <label className="flex shrink-0 items-center gap-2">
                                                    <span className="text-[10px] text-content-muted">
                                                        Stato
                                                    </span>

                                                    <select
                                                        className={`${inputClass} min-h-9 w-auto min-w-36`}
                                                        value={item.status}
                                                        disabled={savingItemId === item.id}
                                                        onChange={(event) => void changeItemStatus(
                                                            item,
                                                            event.target.value as TreatmentPlanItem['status'],
                                                        )}
                                                    >
                                                        <option value={item.status}>
                                                            {itemStatusLabels[item.status]}
                                                        </option>

                                                        {itemTransitions[item.status].map((status) => (
                                                            <option
                                                                key={status}
                                                                value={status}
                                                            >
                                                                {itemStatusLabels[status]}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </label>
                                            </div>

                                            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/10 pt-3 sm:grid-cols-4">
                                                <div>
                                                    <p className="text-[10px] text-content-subtle">
                                                        Quantità
                                                    </p>

                                                    <p className="mt-1 text-xs font-semibold text-content">
                                                        {item.quantity}
                                                    </p>
                                                </div>

                                                <div>
                                                    <p className="text-[10px] text-content-subtle">
                                                        Durata
                                                    </p>

                                                    <p className="mt-1 text-xs font-semibold text-content">
                                                        {item.duration_minutes} min
                                                    </p>
                                                </div>

                                                <div>
                                                    <p className="text-[10px] text-content-subtle">
                                                        Data prevista
                                                    </p>

                                                    <p className="mt-1 text-xs font-semibold text-content">
                                                        {formatDate(item.planned_date)}
                                                    </p>
                                                </div>

                                                <div>
                                                    <p className="text-[10px] text-content-subtle">
                                                        Totale
                                                    </p>

                                                    <p className="mt-1 text-xs font-bold text-cyan-200">
                                                        {formatPrice(item.total_price)}
                                                    </p>
                                                </div>
                                            </div>

                                            <p className="mt-3 text-[10px] text-content-subtle">
                                                <UserRound
                                                    size={11}
                                                    className="mr-1 inline"
                                                />
                                                {item.dentist_name
                                                    || plan.dentist_name
                                                    || 'Professionista non assegnato'
                                                }
                                            </p>

                                            {item.clinical_notes && (
                                                <p className="mt-3 whitespace-pre-wrap border-t border-white/10 pt-3 text-xs leading-5 text-content-muted">
                                                    {item.clinical_notes}
                                                </p>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        )
                    })}
                </div>
            )}
        </section>
    )
}