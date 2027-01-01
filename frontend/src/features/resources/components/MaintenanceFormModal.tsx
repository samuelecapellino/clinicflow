import { useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { Wrench, X } from 'lucide-react'

import type {
    Equipment,
    EquipmentMaintenance,
    EquipmentMaintenancePayload,
    EquipmentMaintenanceType,
    EquipmentMaintenanceUpdatePayload,
} from '../types/resources'

import {
    createEquipmentMaintenance,
    updateEquipmentMaintenance,
} from '../services/resourceService'

interface MaintenanceFormModalProps {
    maintenance?: EquipmentMaintenance | null
    equipments: Equipment[]
    timezone: string
    onClose: () => void
    onSaved: () => void
}

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

const maintenanceTypeLabels: Record<EquipmentMaintenanceType, string> = {
    preventive: 'Manutenzione preventiva',
    breakdown: 'Segnalazione guasto',
    repair: 'Riparazione',
    inspection: 'Ispezione',
}

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        const validationMessages = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()

        return (
            validationMessages[0]
            ?? error.response?.data?.message
            ?? 'Non è stato possibile salvare l’intervento.'
        )
    }

    return 'Si è verificato un errore imprevisto.'
}

function formatDateTimeForInput(
    value: string | null | undefined,
    timezone: string,
): string {
    if (!value) {
        return ''
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return ''
    }

    try {
        const parts = new Intl.DateTimeFormat('en-GB', {
            timeZone: timezone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        }).formatToParts(date)

        const getPart = (type: Intl.DateTimeFormatPartTypes) =>
            parts.find((part) => part.type === type)?.value ?? ''

        return (
            `${getPart('year')}-${getPart('month')}-${getPart('day')}`
            + `T${getPart('hour')}:${getPart('minute')}`
        )
    } catch {
        return ''
    }
}

function getCurrentDateTimeInput(timezone: string): string {
    return formatDateTimeForInput(new Date().toISOString(), timezone)
}

function toApiDateTime(value: string): string {
    return `${value.replace('T', ' ')}:00`
}

export function MaintenanceFormModal({
    maintenance,
    equipments,
    timezone,
    onClose,
    onSaved,
}: MaintenanceFormModalProps) {
    const [equipmentId, setEquipmentId] = useState(
        maintenance
            ? String(maintenance.equipment_id)
            : '',
    )

    const [type, setType] = useState<EquipmentMaintenanceType>(
        maintenance?.type ?? 'preventive',
    )

    const [title, setTitle] = useState(
        maintenance?.title ?? '',
    )

    const [description, setDescription] = useState(
        maintenance?.description ?? '',
    )

    const [startAt, setStartAt] = useState(
        maintenance
            ? formatDateTimeForInput(maintenance.start_at, timezone)
            : getCurrentDateTimeInput(timezone),
    )

    const [endAt, setEndAt] = useState(
        maintenance
            ? formatDateTimeForInput(maintenance.end_at, timezone)
            : '',
    )

    const [technicianName, setTechnicianName] = useState(
        maintenance?.technician_name ?? '',
    )

    const [vendorName, setVendorName] = useState(
        maintenance?.vendor_name ?? '',
    )

    const [cost, setCost] = useState(
        maintenance?.cost !== null && maintenance?.cost !== undefined
            ? String(maintenance.cost)
            : '',
    )

    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const isEditing = Boolean(maintenance)
    const isBreakdown = type === 'breakdown'

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError(null)

        if (!isEditing && !equipmentId) {
            setError('Seleziona un’attrezzatura.')
            return
        }

        if (!startAt) {
            setError('Inserisci la data e l’ora di inizio.')
            return
        }

        if (!isBreakdown && !endAt) {
            setError('Una manutenzione programmata deve avere data e ora di fine.')
            return
        }

        if (endAt && endAt <= startAt) {
            setError('La fine dell’intervento deve essere successiva all’inizio.')
            return
        }

        const parsedCost = cost.trim() === ''
            ? null
            : Number(cost)

        if (
            parsedCost !== null
            && (!Number.isFinite(parsedCost) || parsedCost < 0)
        ) {
            setError('Inserisci un costo valido maggiore o uguale a zero.')
            return
        }

        const commonPayload = {
            title: title.trim(),
            description: description.trim() || null,
            start_at: toApiDateTime(startAt),
            end_at: endAt ? toApiDateTime(endAt) : null,
            technician_name: technicianName.trim() || null,
            vendor_name: vendorName.trim() || null,
            cost: parsedCost,
        }

        setSubmitting(true)

        try {
            if (maintenance) {
                const payload: EquipmentMaintenanceUpdatePayload = {
                    ...commonPayload,
                }

                await updateEquipmentMaintenance(
                    maintenance.id,
                    payload,
                )
            } else {
                const payload: EquipmentMaintenancePayload = {
                    ...commonPayload,
                    equipment_id: Number(equipmentId),
                    type,
                }

                await createEquipmentMaintenance(payload)
            }

            onSaved()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSubmitting(false)
        }
    }

    const availableEquipments = equipments.filter(
        (equipment) =>
            equipment.status !== 'retired'
            || equipment.id === maintenance?.equipment_id,
    )

    return (
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-3 backdrop-blur-md sm:p-6"
            onMouseDown={(event) => {
                if (
                    event.target === event.currentTarget
                    && !submitting
                ) {
                    onClose()
                }
            }}
        >
            <div className="glass-panel my-auto w-full max-w-2xl overflow-hidden rounded-3xl shadow-2xl shadow-black/40">
                <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-amber-400/15 via-transparent to-rose-400/10 px-5 py-5 sm:px-7">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-300/25 bg-amber-400/15 text-amber-200">
                            <Wrench size={21} />
                        </div>

                        <div>
                            <h2 className="text-lg font-bold text-content">
                                {maintenance
                                    ? 'Modifica intervento'
                                    : 'Nuovo intervento'}
                            </h2>

                            <p className="mt-1 text-xs text-content-subtle">
                                {maintenance
                                    ? 'Aggiorna i dati dell’intervento.'
                                    : 'Programma una manutenzione o segnala un guasto.'}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        aria-label="Chiudi finestra"
                        className="rounded-xl border border-white/10 p-2 text-content-muted transition hover:bg-white/10 hover:text-white"
                    >
                        <X size={19} />
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5 sm:p-7">
                        {!isEditing && (
                            <>
                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Attrezzatura *
                                    </span>

                                    <select
                                        value={equipmentId}
                                        onChange={(event) => setEquipmentId(event.target.value)}
                                        required
                                        className={inputClass}
                                    >
                                        <option value="">
                                            Seleziona un’attrezzatura
                                        </option>

                                        {availableEquipments.map((equipment) => (
                                            <option
                                                key={equipment.id}
                                                value={equipment.id}
                                            >
                                                {equipment.name}
                                                {' · '}
                                                {equipment.code}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <label className="block">
                                    <span className="mb-2 block text-sm font-semibold text-content">
                                        Tipo di intervento *
                                    </span>

                                    <select
                                        value={type}
                                        onChange={(event) =>
                                            setType(
                                                event.target.value as EquipmentMaintenanceType,
                                            )
                                        }
                                        className={inputClass}
                                    >
                                        {Object.entries(maintenanceTypeLabels).map(
                                            ([value, label]) => (
                                                <option
                                                    key={value}
                                                    value={value}
                                                >
                                                    {label}
                                                </option>
                                            ),
                                        )}
                                    </select>
                                </label>
                            </>
                        )}

                        {maintenance && (
                            <div className="rounded-xl border border-white/10 bg-white/[0.045] p-3">
                                <p className="text-xs text-content-subtle">
                                    Attrezzatura
                                </p>

                                <p className="mt-1 text-sm font-semibold text-content">
                                    {maintenance.equipment.name}
                                    {' · '}
                                    {maintenance.equipment.code}
                                </p>

                                <p className="mt-2 text-xs text-content-muted">
                                    {maintenanceTypeLabels[maintenance.type]}
                                </p>
                            </div>
                        )}

                        <label className="block">
                            <span className="mb-2 block text-sm font-semibold text-content">
                                Titolo intervento *
                            </span>

                            <input
                                value={title}
                                onChange={(event) => setTitle(event.target.value)}
                                maxLength={180}
                                required
                                placeholder={
                                    isBreakdown
                                        ? 'Es. Guasto autoclave'
                                        : 'Es. Manutenzione periodica'
                                }
                                className={inputClass}
                            />
                        </label>

                        <label className="block">
                            <span className="mb-2 block text-sm font-semibold text-content">
                                Descrizione
                            </span>

                            <textarea
                                value={description}
                                onChange={(event) => setDescription(event.target.value)}
                                maxLength={5000}
                                rows={3}
                                placeholder="Descrivi l’intervento o il problema riscontrato..."
                                className={`${inputClass} min-h-24 resize-y`}
                            />
                        </label>

                        <section>
                            <h3 className="mb-2 text-sm font-semibold text-content">
                                Data e orario
                            </h3>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label>
                                    <span className="mb-1.5 block text-xs text-content-muted">
                                        Inizio *
                                    </span>

                                    <input
                                        type="datetime-local"
                                        value={startAt}
                                        onChange={(event) => setStartAt(event.target.value)}
                                        required
                                        className={inputClass}
                                    />
                                </label>

                                <label>
                                    <span className="mb-1.5 block text-xs text-content-muted">
                                        Fine{isBreakdown ? ' (facoltativa)' : ' *'}
                                    </span>

                                    <input
                                        type="datetime-local"
                                        value={endAt}
                                        onChange={(event) => setEndAt(event.target.value)}
                                        required={!isBreakdown}
                                        className={inputClass}
                                    />
                                </label>
                            </div>

                            <p className="mt-2 text-[11px] text-content-subtle">
                                Fuso orario dello studio: {timezone}.
                            </p>

                            {isBreakdown && (
                                <p className="mt-2 rounded-lg border border-amber-300/15 bg-amber-400/[0.06] p-3 text-xs leading-5 text-amber-100/90">
                                    La segnalazione del guasto rende immediatamente
                                    indisponibile l’attrezzatura. La data di fine
                                    può essere inserita successivamente.
                                </p>
                            )}
                        </section>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Tecnico
                                </span>

                                <input
                                    value={technicianName}
                                    onChange={(event) => setTechnicianName(event.target.value)}
                                    maxLength={180}
                                    placeholder="Nome del tecnico"
                                    className={inputClass}
                                />
                            </label>

                            <label className="block">
                                <span className="mb-2 block text-sm font-semibold text-content">
                                    Fornitore
                                </span>

                                <input
                                    value={vendorName}
                                    onChange={(event) => setVendorName(event.target.value)}
                                    maxLength={180}
                                    placeholder="Azienda o fornitore"
                                    className={inputClass}
                                />
                            </label>
                        </div>

                        <label className="block">
                            <span className="mb-2 block text-sm font-semibold text-content">
                                Costo (€)
                            </span>

                            <input
                                type="number"
                                min={0}
                                max="9999999999.99"
                                step="0.01"
                                value={cost}
                                onChange={(event) => setCost(event.target.value)}
                                placeholder="0,00"
                                className={inputClass}
                            />
                        </label>

                        {error && (
                            <div className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-3">
                                <p className="text-sm leading-6 text-rose-200">
                                    {error}
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col-reverse gap-3 border-t border-white/10 bg-white/[0.025] p-5 sm:flex-row sm:justify-end sm:px-7">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="min-h-11 rounded-xl border border-white/10 px-5 py-2 text-xs font-semibold text-content-muted transition hover:bg-white/10 hover:text-content"
                        >
                            Annulla
                        </button>

                        <button
                            type="submit"
                            disabled={submitting || (!isEditing && availableEquipments.length === 0)}
                            className="min-h-11 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-950/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {submitting
                                ? 'Salvataggio...'
                                : maintenance
                                    ? 'Salva modifiche'
                                    : isBreakdown
                                        ? 'Segnala guasto'
                                        : 'Programma intervento'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}