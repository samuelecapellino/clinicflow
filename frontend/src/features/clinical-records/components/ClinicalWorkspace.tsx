
import { useEffect, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import {
    Activity,
    BookOpen,
    Download,
    FileText,
    Save,
    Stethoscope,
    Upload,
} from 'lucide-react'

import { Button } from '../../../components/ui/button'

import {
    createClinicalRecord,
    createOdontogram,
    downloadClinicalDocument,
    getClinicalDocuments,
    getClinicalRecord,
    getClinicalRecords,
    getOdontogram,
    getOdontograms,
    getPatientTreatments,
    updateClinicalRecord,
    updatePatientTreatment,
    uploadClinicalDocument,
} from '../services/clinicalService'

import type {
    ClinicalDocument,
    ClinicalDocumentType,
    ClinicalRecord,
    ClinicalRecordPayload,
    ClinicalRecordSummary,
    Odontogram,
    OdontogramChart,
    OdontogramSummary,
    PatientTreatment,
    PatientTreatmentStatus,
    ToothCondition,
    ToothSurface,
} from '../types/clinical'

import { TreatmentPlansPanel } from '../../treatments/components/TreatmentPlansPanel'

interface ClinicalWorkspaceProps {
    patientId: number
}

type ClinicalTab = 'records' | 'odontogram' | 'treatments' | 'documents'

interface ApiError {
    message?: string
    errors?: Record<string, string[]>
}

const tabs: {
    id: ClinicalTab
    label: string
    icon: typeof BookOpen
}[] = [
    { id: 'records', label: 'Cartella clinica', icon: BookOpen },
    { id: 'odontogram', label: 'Odontogramma', icon: Activity },
    { id: 'treatments', label: 'Trattamenti', icon: Stethoscope },
    { id: 'documents', label: 'Documenti', icon: FileText },
]

const recordTypeLabels: Record<string, string> = {
    visit: 'Visita',
    anamnesis: 'Anamnesi',
    follow_up: 'Controllo',
    emergency: 'Urgenza',
    other: 'Altro',
}

const toothConditionLabels: Record<ToothCondition, string> = {
    healthy: 'Sano',
    caries: 'Carie',
    filling: 'Otturazione',
    crown: 'Corona',
    implant: 'Impianto',
    missing: 'Assente',
    root_canal: 'Devitalizzato',
    fracture: 'Frattura',
    extraction_planned: 'Estrazione prevista',
    bridge: 'Ponte',
    sealant: 'Sigillatura',
    unerupted: 'Non erotto',
    residual_root: 'Radice residua',
}

const toothConditions = Object.keys(
    toothConditionLabels,
) as ToothCondition[]

const toothSurfaces: {
    id: ToothSurface
    label: string
}[] = [
    { id: 'mesial', label: 'Mesiale' },
    { id: 'distal', label: 'Distale' },
    { id: 'occlusal', label: 'Occlusale' },
    { id: 'buccal', label: 'Vestibolare' },
    { id: 'lingual', label: 'Linguale' },
    { id: 'incisal', label: 'Incisale' },
    { id: 'cervical', label: 'Cervicale' },
]

const toothRows = [
    {
        label: 'Arcata superiore · destra',
        teeth: ['18', '17', '16', '15', '14', '13', '12', '11'],
    },
    {
        label: 'Arcata superiore · sinistra',
        teeth: ['21', '22', '23', '24', '25', '26', '27', '28'],
    },
    {
        label: 'Arcata inferiore · destra',
        teeth: ['48', '47', '46', '45', '44', '43', '42', '41'],
    },
    {
        label: 'Arcata inferiore · sinistra',
        teeth: ['31', '32', '33', '34', '35', '36', '37', '38'],
    },
]

const deciduousRows = [
    ['55', '54', '53', '52', '51', '61', '62', '63', '64', '65'],
    ['85', '84', '83', '82', '81', '71', '72', '73', '74', '75'],
]

const treatmentStatusLabels: Record<PatientTreatmentStatus, string> = {
    planned: 'Pianificato',
    approved: 'Approvato',
    in_progress: 'In corso',
    completed: 'Completato',
    cancelled: 'Annullato',
    on_hold: 'In pausa',
}

const treatmentStatusStyles: Record<PatientTreatmentStatus, string> = {
    planned: 'bg-blue-400/10 text-blue-200',
    approved: 'bg-cyan-400/10 text-cyan-200',
    in_progress: 'bg-violet-400/10 text-violet-200',
    completed: 'bg-emerald-400/10 text-emerald-200',
    cancelled: 'bg-rose-400/10 text-rose-200',
    on_hold: 'bg-amber-400/10 text-amber-200',
}

const documentTypeLabels: Record<ClinicalDocumentType, string> = {
    radiograph: 'Radiografia',
    photograph: 'Fotografia',
    report: 'Referto',
    consent: 'Consenso informato',
    prescription: 'Prescrizione',
    other: 'Altro',
}

const inputClass = `
    glass-control min-h-11 w-full rounded-xl px-3 py-2
    text-sm text-content outline-none
`

function getErrorMessage(error: unknown): string {
    if (isAxiosError<ApiError>(error)) {
        const status = error.response?.status
        const validationMessage = Object.values(
            error.response?.data?.errors ?? {},
        ).flat()[0]

        if (status === 403) {
            return 'Il tuo ruolo non è autorizzato ad accedere a questa sezione clinica.'
        }

        if (status === 404) {
            return 'La risorsa richiesta non è disponibile o non appartiene a questo paziente.'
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

function formatDateTime(value: string | null): string {
    if (!value) {
        return 'Data non disponibile'
    }

    return new Intl.DateTimeFormat('it-IT', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value))
}

function formatDate(value: string | null): string {
    if (!value) {
        return '—'
    }

    return new Intl.DateTimeFormat('it-IT', {
        dateStyle: 'medium',
    }).format(new Date(`${value.slice(0, 10)}T12:00:00`))
}

function formatFileSize(bytes: number): string {
    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const initialRecordDraft: ClinicalRecordPayload = {
    record_type: 'visit',
    title: '',
    anamnesis: '',
    diagnosis: '',
    notes: '',
    clinical_findings: '',
}

export function ClinicalWorkspace({
    patientId,
}: ClinicalWorkspaceProps) {
    const [activeTab, setActiveTab] =
        useState<ClinicalTab>('records')

    const [loading, setLoading] = useState(false)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [success, setSuccess] = useState<string | null>(null)
    const [refreshKey, setRefreshKey] = useState(0)

    const [records, setRecords] =
        useState<ClinicalRecordSummary[]>([])
    const [selectedRecord, setSelectedRecord] =
        useState<ClinicalRecord | null>(null)
    const [recordDraft, setRecordDraft] =
        useState<ClinicalRecordPayload>(initialRecordDraft)
    const [editingRecordId, setEditingRecordId] =
        useState<number | null>(null)
    const [showRecordForm, setShowRecordForm] =
        useState(false)

    const [odontograms, setOdontograms] =
        useState<OdontogramSummary[]>([])
    const [chartData, setChartData] =
        useState<OdontogramChart>({})
    const [selectedTooth, setSelectedTooth] = useState('11')
    const [odontogramNotes, setOdontogramNotes] = useState('')
    const [selectedOdontogram, setSelectedOdontogram] =
        useState<Odontogram | null>(null)

    const [treatments, setTreatments] =
        useState<PatientTreatment[]>([])

    const [documents, setDocuments] =
        useState<ClinicalDocument[]>([])
    const [documentType, setDocumentType] =
        useState<ClinicalDocumentType>('radiograph')
    const [documentDescription, setDocumentDescription] =
        useState('')
    const [documentFile, setDocumentFile] =
        useState<File | null>(null)

    useEffect(() => {
        let active = true

        async function loadSection() {
            setLoading(true)
            setError(null)
            setSuccess(null)

            try {
                switch (activeTab) {
                    case 'records': {
                        const response = await getClinicalRecords(patientId)

                        if (active) {
                            setRecords(response.data)
                        }

                        break
                    }

                    case 'odontogram': {
                        const response = await getOdontograms(patientId)

                        if (active) {
                            setOdontograms(response.data)
                            setSelectedOdontogram(null)
                            setChartData({})
                            setOdontogramNotes('')
                        }

                        if (response.data.length > 0) {
                            const latest = await getOdontogram(
                                patientId,
                                response.data[0].id,
                            )

                            if (active) {
                                setSelectedOdontogram(latest)
                                setChartData(latest.chart_data)
                                setOdontogramNotes(latest.notes ?? '')
                            }
                        }

                        break
                    }

                    case 'treatments': {
                        const response =
                            await getPatientTreatments(patientId)

                        if (active) {
                            setTreatments(response.data)
                        }

                        break
                    }

                    case 'documents': {
                        const response =
                            await getClinicalDocuments(patientId)

                        if (active) {
                            setDocuments(response.data)
                        }

                        break
                    }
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

        void loadSection()

        return () => {
            active = false
        }
    }, [patientId, activeTab, refreshKey])

    function refreshSection() {
        setRefreshKey((current) => current + 1)
    }

    function resetRecordForm() {
        setRecordDraft(initialRecordDraft)
        setEditingRecordId(null)
        setShowRecordForm(false)
        setSelectedRecord(null)
    }

    async function openRecord(recordId: number) {
        setError(null)
        setSuccess(null)
        setLoading(true)

        try {
            const record = await getClinicalRecord(patientId, recordId)
            setSelectedRecord(record)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setLoading(false)
        }
    }

    function startCreateRecord() {
        setSelectedRecord(null)
        setRecordDraft(initialRecordDraft)
        setEditingRecordId(null)
        setShowRecordForm(true)
        setError(null)
        setSuccess(null)
    }

    async function startEditRecord(recordId: number) {
        setError(null)
        setSuccess(null)
        setLoading(true)

        try {
            const record = await getClinicalRecord(patientId, recordId)

            setSelectedRecord(record)
            setEditingRecordId(record.id)
            setRecordDraft({
                record_type: record.record_type,
                title: record.title ?? '',
                anamnesis: record.anamnesis ?? '',
                diagnosis: record.diagnosis ?? '',
                notes: record.notes ?? '',
                clinical_findings: record.clinical_findings ?? '',
            })
            setShowRecordForm(true)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setLoading(false)
        }
    }

    async function handleRecordSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setSaving(true)
        setError(null)
        setSuccess(null)

        try {
            if (editingRecordId !== null) {
                await updateClinicalRecord(
                    patientId,
                    editingRecordId,
                    recordDraft,
                )

                setSuccess('Registrazione clinica aggiornata.')
            } else {
                await createClinicalRecord(patientId, recordDraft)
                setSuccess('Registrazione clinica creata.')
            }

            resetRecordForm()
            refreshSection()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSaving(false)
        }
    }

    function updateSelectedTooth(
        updates: Partial<{
            condition: ToothCondition
            surfaces: ToothSurface[]
            notes: string | null
        }>,
    ) {
        setChartData((current) => ({
            ...current,
            [selectedTooth]: {
                condition: current[selectedTooth]?.condition ?? 'healthy',
                surfaces: current[selectedTooth]?.surfaces ?? [],
                notes: current[selectedTooth]?.notes ?? null,
                ...updates,
            },
        }))
    }

    function toggleSurface(surface: ToothSurface) {
        const currentSurfaces =
            chartData[selectedTooth]?.surfaces ?? []

        const nextSurfaces = currentSurfaces.includes(surface)
            ? currentSurfaces.filter((item) => item !== surface)
            : [...currentSurfaces, surface]

        updateSelectedTooth({ surfaces: nextSurfaces })
    }

    async function saveOdontogram() {
        if (Object.keys(chartData).length === 0) {
            setError('Seleziona almeno un dente prima di salvare.')
            return
        }

        setSaving(true)
        setError(null)
        setSuccess(null)

        try {
            const odontogram = await createOdontogram(patientId, {
                chart_data: chartData,
                notes: odontogramNotes || null,
            })

            setSelectedOdontogram(odontogram)
            setSuccess('Nuova versione dell’odontogramma salvata.')
            refreshSection()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSaving(false)
        }
    }

    async function openOdontogram(odontogramId: number) {
        setError(null)
        setLoading(true)

        try {
            const odontogram = await getOdontogram(
                patientId,
                odontogramId,
            )

            setSelectedOdontogram(odontogram)
            setChartData(odontogram.chart_data)
            setOdontogramNotes(odontogram.notes ?? '')
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setLoading(false)
        }
    }

    async function changeTreatmentStatus(
        treatment: PatientTreatment,
        status: PatientTreatmentStatus,
    ) {
        setError(null)
        setSuccess(null)

        try {
            await updatePatientTreatment(
                patientId,
                treatment.id,
                { status },
            )

            setSuccess('Stato del trattamento aggiornato.')
            refreshSection()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        }
    }

    async function handleDocumentUpload(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault()

        if (!documentFile) {
            setError('Seleziona un file da caricare.')
            return
        }

        setSaving(true)
        setError(null)
        setSuccess(null)

        try {
            await uploadClinicalDocument(patientId, {
                document_type: documentType,
                description: documentDescription || null,
                file: documentFile,
            })

            setDocumentFile(null)
            setDocumentDescription('')
            setSuccess('Documento clinico caricato correttamente.')
            refreshSection()
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        } finally {
            setSaving(false)
        }
    }

    async function handleDocumentDownload(
        documentItem: ClinicalDocument,
    ) {
        setError(null)

        try {
            const blob = await downloadClinicalDocument(
                patientId,
                documentItem.id,
            )

            const url = URL.createObjectURL(blob)
            const anchor = window.document.createElement('a')

            anchor.href = url
            anchor.download = documentItem.original_name

            window.document.body.appendChild(anchor)
            anchor.click()
            anchor.remove()

            URL.revokeObjectURL(url)
        } catch (requestError: unknown) {
            setError(getErrorMessage(requestError))
        }
    }

    const selectedToothData = chartData[selectedTooth] ?? {
        condition: 'healthy' as ToothCondition,
        surfaces: [] as ToothSurface[],
        notes: null,
    }

    return (
        <section className="space-y-5 border-t border-white/10 pt-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <div className="flex items-center gap-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-300/20 bg-violet-400/10 text-violet-200">
                            <Activity size={18} />
                        </div>

                        <h3 className="text-base font-bold text-content">
                            Area clinica
                        </h3>
                    </div>

                    <p className="mt-2 text-xs leading-5 text-content-subtle">
                        Informazioni sanitarie separate dal profilo amministrativo.
                        L'accesso è verificato dal server in base ai permessi.
                    </p>
                </div>

                <span className="w-fit rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1 text-[10px] font-semibold text-violet-200">
                    Dati riservati
                </span>
            </div>

            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                {tabs.map((tab) => {
                    const Icon = tab.icon
                    const active = activeTab === tab.id

                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                                setActiveTab(tab.id)
                                setError(null)
                                setSuccess(null)
                                setSelectedRecord(null)
                                setShowRecordForm(false)
                            }}
                            className={`
                                flex min-h-12 items-center justify-center gap-2 rounded-xl
                                border px-3 py-2 text-xs font-semibold transition
                                ${active
                                    ? 'border-violet-300/35 bg-violet-400/15 text-violet-100 shadow-lg shadow-violet-950/20'
                                    : 'border-white/10 bg-white/[0.025] text-content-muted hover:bg-white/[0.06] hover:text-content'
                                }
                            `}
                        >
                            <Icon size={15} />
                            <span>{tab.label}</span>
                        </button>
                    )
                })}
            </div>

            {error && (
                <div
                    role="alert"
                    className="rounded-xl border border-rose-300/20 bg-rose-400/10 p-3 text-sm text-rose-200"
                >
                    {error}
                </div>
            )}

            {success && (
                <div
                    role="status"
                    className="rounded-xl border border-emerald-300/20 bg-emerald-400/10 p-3 text-sm text-emerald-200"
                >
                    {success}
                </div>
            )}

            {loading ? (
                <div className="flex min-h-36 flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.025]">
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-200" />
                    <p className="mt-3 text-xs text-content-muted">
                        Caricamento dati clinici...
                    </p>
                </div>
            ) : (
                <>
                    {activeTab === 'records' && (
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h4 className="text-sm font-bold text-violet-200">
                                        Registrazioni cliniche
                                    </h4>
                                    <p className="mt-1 text-xs text-content-subtle">
                                        Visite, anamnesi, diagnosi e osservazioni.
                                    </p>
                                </div>

                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={startCreateRecord}
                                >
                                    <BookOpen size={14} />
                                    Nuova registrazione
                                </Button>
                            </div>

                            {showRecordForm && (
                                <form
                                    onSubmit={handleRecordSubmit}
                                    className="space-y-4 rounded-2xl border border-violet-300/20 bg-violet-400/[0.045] p-4"
                                >
                                    <div className="flex items-center justify-between gap-3">
                                        <h5 className="text-sm font-bold text-content">
                                            {editingRecordId
                                                ? 'Modifica registrazione'
                                                : 'Nuova registrazione'
                                            }
                                        </h5>

                                        <button
                                            type="button"
                                            onClick={resetRecordForm}
                                            className="text-xs text-content-muted hover:text-content"
                                        >
                                            Annulla
                                        </button>
                                    </div>

                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <label className="space-y-1.5">
                                            <span className="text-xs text-content-muted">
                                                Tipologia
                                            </span>
                                            <select
                                                className={inputClass}
                                                value={recordDraft.record_type}
                                                onChange={(event) => setRecordDraft({
                                                    ...recordDraft,
                                                    record_type: event.target.value as ClinicalRecordPayload['record_type'],
                                                })}
                                            >
                                                {Object.entries(recordTypeLabels).map(([value, label]) => (
                                                    <option key={value} value={value}>
                                                        {label}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        <label className="space-y-1.5">
                                            <span className="text-xs text-content-muted">
                                                Titolo
                                            </span>
                                            <input
                                                className={inputClass}
                                                maxLength={150}
                                                value={recordDraft.title ?? ''}
                                                onChange={(event) => setRecordDraft({
                                                    ...recordDraft,
                                                    title: event.target.value,
                                                })}
                                                placeholder="Es. Prima visita"
                                            />
                                        </label>
                                    </div>

                                    {([
                                        ['anamnesis', 'Anamnesi'],
                                        ['diagnosis', 'Diagnosi'],
                                        ['clinical_findings', 'Riscontri clinici'],
                                        ['notes', 'Note cliniche'],
                                    ] as const).map(([field, label]) => (
                                        <label key={field} className="block space-y-1.5">
                                            <span className="text-xs text-content-muted">
                                                {label}
                                            </span>
                                            <textarea
                                                className={`${inputClass} min-h-24 resize-y`}
                                                maxLength={20000}
                                                value={recordDraft[field] ?? ''}
                                                onChange={(event) => setRecordDraft({
                                                    ...recordDraft,
                                                    [field]: event.target.value,
                                                })}
                                                placeholder={`${label}...`}
                                            />
                                        </label>
                                    ))}

                                    <div className="flex justify-end">
                                        <Button
                                            type="submit"
                                            size="sm"
                                            disabled={saving}
                                        >
                                            <Save size={14} />
                                            {saving ? 'Salvataggio...' : 'Salva registrazione'}
                                        </Button>
                                    </div>
                                </form>
                            )}

                            {records.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-outline p-7 text-center">
                                    <BookOpen size={25} className="mx-auto text-content-subtle" />
                                    <p className="mt-3 text-sm font-medium text-content">
                                        Nessuna registrazione clinica.
                                    </p>
                                    <p className="mt-1 text-xs text-content-subtle">
                                        Le nuove visite e annotazioni appariranno qui.
                                    </p>
                                </div>
                            ) : (
                                <div className="grid gap-3">
                                    {records.map((record) => (
                                        <div
                                            key={record.id}
                                            className="rounded-xl border border-white/10 bg-white/[0.025] p-4"
                                        >
                                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <h5 className="text-sm font-semibold text-content">
                                                            {record.title || recordTypeLabels[record.record_type]}
                                                        </h5>
                                                        <span className="rounded-full bg-violet-400/10 px-2 py-1 text-[10px] text-violet-200">
                                                            {recordTypeLabels[record.record_type] ?? record.record_type}
                                                        </span>
                                                    </div>

                                                    <p className="mt-1 text-xs text-content-muted">
                                                        {formatDateTime(record.recorded_at)}
                                                        {' · '}
                                                        {record.creator_name || 'Professionista'}
                                                    </p>
                                                </div>

                                                <div className="flex shrink-0 gap-2">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="secondary"
                                                        onClick={() => void openRecord(record.id)}
                                                    >
                                                        Apri
                                                    </Button>

                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        onClick={() => void startEditRecord(record.id)}
                                                    >
                                                        Modifica
                                                    </Button>
                                                </div>
                                            </div>

                                            {selectedRecord?.id === record.id && (
                                                <div className="mt-4 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
                                                    {([
                                                        ['anamnesis', 'Anamnesi'],
                                                        ['diagnosis', 'Diagnosi'],
                                                        ['clinical_findings', 'Riscontri clinici'],
                                                        ['notes', 'Note'],
                                                    ] as const).map(([field, label]) => (
                                                        <div key={field}>
                                                            <p className="text-[10px] font-semibold uppercase tracking-wide text-content-subtle">
                                                                {label}
                                                            </p>
                                                            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-content-muted">
                                                                {selectedRecord[field] || 'Non specificato'}
                                                            </p>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'odontogram' && (
                        <div className="space-y-4">
                            <div>
                                <h4 className="text-sm font-bold text-cyan-200">
                                    Odontogramma digitale
                                </h4>
                                <p className="mt-1 text-xs text-content-subtle">
                                    Seleziona un elemento dentale e registra la condizione osservata.
                                    Ogni salvataggio crea una nuova versione storica.
                                </p>
                            </div>

                            <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-content-muted">
                                        Dentizione permanente · FDI
                                    </span>
                                    <span className="text-[10px] text-content-subtle">
                                        Selezionato: dente {selectedTooth}
                                    </span>
                                </div>

                                {toothRows.map((row) => (
                                    <div key={row.label} className="mb-4 last:mb-0">
                                        <p className="mb-2 text-[10px] text-content-subtle">
                                            {row.label}
                                        </p>

                                        <div className="grid grid-cols-8 gap-1.5 sm:gap-2">
                                            {row.teeth.map((tooth) => (
                                                <button
                                                    key={tooth}
                                                    type="button"
                                                    onClick={() => setSelectedTooth(tooth)}
                                                    className={`
                                                        flex min-h-10 items-center justify-center rounded-lg border
                                                        text-xs font-bold transition
                                                        ${selectedTooth === tooth
                                                            ? 'border-cyan-200 bg-cyan-300/20 text-cyan-100 ring-2 ring-cyan-300/20'
                                                            : chartData[tooth]?.condition === 'caries'
                                                                ? 'border-rose-300/30 bg-rose-400/15 text-rose-200'
                                                                : chartData[tooth]?.condition === 'healthy'
                                                                    ? 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200'
                                                                    : chartData[tooth]
                                                                        ? 'border-violet-300/25 bg-violet-400/15 text-violet-200'
                                                                        : 'border-white/10 bg-white/[0.035] text-content-muted hover:bg-white/10'
                                                        }
                                                    `}
                                                >
                                                    {tooth}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ))}

                                <div className="mt-6 border-t border-white/10 pt-4">
                                    <p className="mb-3 text-xs font-semibold text-content-muted">
                                        Dentizione decidua
                                    </p>

                                    {deciduousRows.map((row, index) => (
                                        <div
                                            key={index}
                                            className="mb-2 grid grid-cols-10 gap-1.5 sm:gap-2"
                                        >
                                            {row.map((tooth) => (
                                                <button
                                                    key={tooth}
                                                    type="button"
                                                    onClick={() => setSelectedTooth(tooth)}
                                                    className={`
                                                        flex min-h-9 items-center justify-center rounded-lg border
                                                        text-[10px] font-bold transition
                                                        ${selectedTooth === tooth
                                                            ? 'border-cyan-200 bg-cyan-300/20 text-cyan-100 ring-2 ring-cyan-300/20'
                                                            : chartData[tooth]
                                                                ? 'border-violet-300/25 bg-violet-400/15 text-violet-200'
                                                                : 'border-white/10 bg-white/[0.035] text-content-muted hover:bg-white/10'
                                                        }
                                                    `}
                                                >
                                                    {tooth}
                                                </button>
                                            ))}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="grid gap-4 rounded-2xl border border-white/10 bg-white/[0.025] p-4 lg:grid-cols-2">
                                <label className="space-y-1.5">
                                    <span className="text-xs text-content-muted">
                                        Condizione del dente {selectedTooth}
                                    </span>

                                    <select
                                        className={inputClass}
                                        value={selectedToothData.condition}
                                        onChange={(event) => updateSelectedTooth({
                                            condition: event.target.value as ToothCondition,
                                        })}
                                    >
                                        {toothConditions.map((condition) => (
                                            <option key={condition} value={condition}>
                                                {toothConditionLabels[condition]}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <div>
                                    <p className="mb-2 text-xs text-content-muted">
                                        Superfici interessate
                                    </p>

                                    <div className="flex flex-wrap gap-2">
                                        {toothSurfaces.map((surface) => {
                                            const checked = (
                                                selectedToothData.surfaces ?? []
                                            ).includes(surface.id)

                                            return (
                                                <label
                                                    key={surface.id}
                                                    className={`
                                                        cursor-pointer rounded-lg border px-2.5 py-2 text-[11px] transition
                                                        ${checked
                                                            ? 'border-cyan-300/30 bg-cyan-400/15 text-cyan-100'
                                                            : 'border-white/10 bg-white/[0.025] text-content-muted'
                                                        }
                                                    `}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        className="sr-only"
                                                        checked={checked}
                                                        onChange={() => toggleSurface(surface.id)}
                                                    />
                                                    {surface.label}
                                                </label>
                                            )
                                        })}
                                    </div>
                                </div>

                                <label className="space-y-1.5 lg:col-span-2">
                                    <span className="text-xs text-content-muted">
                                        Note sul dente selezionato
                                    </span>
                                    <textarea
                                        className={`${inputClass} min-h-20 resize-y`}
                                        maxLength={500}
                                        value={selectedToothData.notes ?? ''}
                                        onChange={(event) => updateSelectedTooth({
                                            notes: event.target.value,
                                        })}
                                        placeholder="Annotazioni..."
                                    />
                                </label>

                                <label className="space-y-1.5 lg:col-span-2">
                                    <span className="text-xs text-content-muted">
                                        Note generali dell'odontogramma
                                    </span>
                                    <textarea
                                        className={`${inputClass} min-h-20 resize-y`}
                                        maxLength={1000}
                                        value={odontogramNotes}
                                        onChange={(event) => setOdontogramNotes(event.target.value)}
                                        placeholder="Osservazioni generali..."
                                    />
                                </label>

                                <div className="flex flex-wrap items-center justify-between gap-3 lg:col-span-2">
                                    <span className="text-[11px] text-content-subtle">
                                        {Object.keys(chartData).length} elementi dentali registrati
                                    </span>

                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={saving}
                                        onClick={() => void saveOdontogram()}
                                    >
                                        <Save size={14} />
                                        {saving ? 'Salvataggio...' : 'Salva nuova versione'}
                                    </Button>
                                </div>
                            </div>

                            <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                                <h5 className="text-xs font-bold text-content">
                                    Storico odontogrammi
                                </h5>

                                {odontograms.length === 0 ? (
                                    <p className="mt-3 text-xs text-content-subtle">
                                        Nessuna versione salvata.
                                    </p>
                                ) : (
                                    <div className="mt-3 space-y-2">
                                        {odontograms.map((item) => (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => void openOdontogram(item.id)}
                                                className={`
                                                    flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-left transition
                                                    ${selectedOdontogram?.id === item.id
                                                        ? 'border-cyan-300/30 bg-cyan-400/10'
                                                        : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.06]'
                                                    }
                                                `}
                                            >
                                                <span className="text-xs font-semibold text-content">
                                                    Versione #{item.id}
                                                </span>
                                                <span className="text-[11px] text-content-muted">
                                                    {formatDateTime(item.recorded_at)}
                                                    {' · '}
                                                    {item.creator_name || 'Professionista'}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'treatments' && (
                        <div className="space-y-6">
                            <TreatmentPlansPanel patientId={patientId} />

                            <div className="space-y-4">
                                <div>
                                    <h4 className="text-sm font-bold text-pink-200">
                                        Storico trattamenti
                                    </h4>
                                    <p className="mt-1 text-xs text-content-subtle">
                                        Prestazioni già associate al paziente, stato di avanzamento
                                        e storico economico.
                                    </p>
                                </div>

                                {treatments.length === 0 ? (
                                    <div className="rounded-2xl border border-dashed border-outline p-7 text-center">
                                        <Stethoscope size={25} className="mx-auto text-content-subtle" />
                                        <p className="mt-3 text-sm font-medium text-content">
                                            Nessun trattamento nello storico.
                                        </p>
                                        <p className="mt-1 text-xs text-content-subtle">
                                            I trattamenti già associati al paziente appariranno qui.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {treatments.map((treatment) => (
                                            <div
                                                key={treatment.id}
                                                className="rounded-2xl border border-white/10 bg-white/[0.025] p-4"
                                            >
                                                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                                    <div className="min-w-0">
                                                        <h5 className="text-sm font-bold text-content">
                                                            {treatment.name}
                                                        </h5>

                                                        {treatment.catalog_code && (
                                                            <p className="mt-1 text-[10px] text-content-subtle">
                                                                Codice: {treatment.catalog_code}
                                                            </p>
                                                        )}

                                                        {treatment.description && (
                                                            <p className="mt-2 text-xs leading-5 text-content-muted">
                                                                {treatment.description}
                                                            </p>
                                                        )}
                                                    </div>

                                                    <span className={`
                                                        w-fit shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold
                                                        ${treatmentStatusStyles[treatment.status]}
                                                    `}>
                                                        {treatmentStatusLabels[treatment.status]}
                                                    </span>
                                                </div>

                                                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3 sm:grid-cols-4">
                                                    <div>
                                                        <p className="text-[10px] text-content-subtle">Quantità</p>
                                                        <p className="mt-1 text-sm font-semibold text-content">
                                                            {treatment.quantity}
                                                        </p>
                                                    </div>

                                                    <div>
                                                        <p className="text-[10px] text-content-subtle">Durata</p>
                                                        <p className="mt-1 text-sm font-semibold text-content">
                                                            {treatment.duration_minutes} min
                                                        </p>
                                                    </div>

                                                    <div>
                                                        <p className="text-[10px] text-content-subtle">Prezzo unitario</p>
                                                        <p className="mt-1 text-sm font-semibold text-content">
                                                            {Number(treatment.unit_price).toFixed(2)} €
                                                        </p>
                                                    </div>

                                                    <div>
                                                        <p className="text-[10px] text-content-subtle">Totale</p>
                                                        <p className="mt-1 text-sm font-bold text-cyan-200">
                                                            {Number(treatment.total_price).toFixed(2)} €
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                                    <p className="text-[11px] text-content-subtle">
                                                        Previsto: {formatDate(treatment.planned_date)}
                                                        {' · '}
                                                        {treatment.dentist_name || 'Professionista non assegnato'}
                                                    </p>

                                                    <label className="flex items-center gap-2">
                                                        <span className="text-[11px] text-content-muted">
                                                            Stato
                                                        </span>
                                                        <select
                                                            className={`${inputClass} min-h-9 w-auto min-w-36`}
                                                            value={treatment.status}
                                                            onChange={(event) => void changeTreatmentStatus(
                                                                treatment,
                                                                event.target.value as PatientTreatmentStatus,
                                                            )}
                                                        >
                                                            {Object.entries(treatmentStatusLabels).map(([value, label]) => (
                                                                <option key={value} value={value}>
                                                                    {label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </label>
                                                </div>

                                                {treatment.clinical_notes && (
                                                    <p className="mt-3 whitespace-pre-wrap border-t border-white/10 pt-3 text-xs leading-5 text-content-muted">
                                                        {treatment.clinical_notes}
                                                    </p>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'documents' && (
                        <div className="space-y-4">
                            <div>
                                <h4 className="text-sm font-bold text-violet-200">
                                    Documenti clinici
                                </h4>
                                <p className="mt-1 text-xs text-content-subtle">
                                    Radiografie, fotografie, referti, prescrizioni e consensi.
                                    I file sono conservati in archivio privato.
                                </p>
                            </div>

                            <form
                                onSubmit={handleDocumentUpload}
                                className="space-y-3 rounded-2xl border border-violet-300/20 bg-violet-400/[0.045] p-4"
                            >
                                <h5 className="text-xs font-bold text-content">
                                    Carica un nuovo documento
                                </h5>

                                <div className="grid gap-3 sm:grid-cols-2">
                                    <label className="space-y-1.5">
                                        <span className="text-xs text-content-muted">
                                            Tipologia
                                        </span>
                                        <select
                                            className={inputClass}
                                            value={documentType}
                                            onChange={(event) => setDocumentType(
                                                event.target.value as ClinicalDocumentType,
                                            )}
                                        >
                                            {Object.entries(documentTypeLabels).map(([value, label]) => (
                                                <option key={value} value={value}>
                                                    {label}
                                                </option>
                                            ))}
                                        </select>
                                    </label>

                                    <label className="space-y-1.5">
                                        <span className="text-xs text-content-muted">
                                            File · PDF, JPG, PNG, WEBP · max 20 MB
                                        </span>
                                        <input
                                            className={`${inputClass} file:mr-2 file:rounded-lg file:border-0 file:bg-violet-400/15 file:px-2 file:py-1 file:text-xs file:text-violet-100`}
                                            type="file"
                                            accept=".pdf,.jpg,.jpeg,.png,.webp"
                                            onChange={(event) => setDocumentFile(
                                                event.target.files?.[0] ?? null,
                                            )}
                                        />
                                    </label>
                                </div>

                                <label className="block space-y-1.5">
                                    <span className="text-xs text-content-muted">
                                        Descrizione
                                    </span>
                                    <input
                                        className={inputClass}
                                        maxLength={500}
                                        value={documentDescription}
                                        onChange={(event) => setDocumentDescription(event.target.value)}
                                        placeholder="Descrizione facoltativa..."
                                    />
                                </label>

                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <span className="text-[11px] text-content-subtle">
                                        {documentFile
                                            ? `${documentFile.name} · ${formatFileSize(documentFile.size)}`
                                            : 'Nessun file selezionato'
                                        }
                                    </span>

                                    <Button
                                        type="submit"
                                        size="sm"
                                        disabled={saving || !documentFile}
                                    >
                                        <Upload size={14} />
                                        {saving ? 'Caricamento...' : 'Carica documento'}
                                    </Button>
                                </div>
                            </form>

                            {documents.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-outline p-7 text-center">
                                    <FileText size={25} className="mx-auto text-content-subtle" />
                                    <p className="mt-3 text-sm font-medium text-content">
                                        Nessun documento clinico.
                                    </p>
                                    <p className="mt-1 text-xs text-content-subtle">
                                        I documenti caricati appariranno in questo elenco.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {documents.map((item) => (
                                        <div
                                            key={item.id}
                                            className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3 sm:flex-row sm:items-center sm:justify-between"
                                        >
                                            <div className="flex min-w-0 items-center gap-3">
                                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-400/10 text-violet-200">
                                                    <FileText size={18} />
                                                </div>

                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-semibold text-content">
                                                        {item.original_name}
                                                    </p>
                                                    <p className="mt-1 text-[11px] text-content-subtle">
                                                        {documentTypeLabels[item.document_type]}
                                                        {' · '}
                                                        {formatFileSize(item.file_size)}
                                                        {' · '}
                                                        {formatDate(item.created_at)}
                                                    </p>
                                                    {item.description && (
                                                        <p className="mt-1 text-xs text-content-muted">
                                                            {item.description}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="secondary"
                                                onClick={() => void handleDocumentDownload(item)}
                                            >
                                                <Download size={14} />
                                                Scarica
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}
        </section>
    )
}
