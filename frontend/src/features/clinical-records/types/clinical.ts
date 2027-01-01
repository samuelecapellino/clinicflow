export interface ClinicalPagination<T> {
    data: T[]
    current_page: number
    last_page: number
    per_page: number
    total: number
}

export type ClinicalRecordType =
    | 'visit'
    | 'anamnesis'
    | 'follow_up'
    | 'emergency'
    | 'other'

export interface ClinicalRecordSummary {
    id: number
    record_type: ClinicalRecordType
    title: string | null
    recorded_at: string | null
    created_by: number | null
    creator_name: string | null
    created_at: string | null
}

export interface ClinicalRecord extends ClinicalRecordSummary {
    patient_id: number
    anamnesis: string | null
    diagnosis: string | null
    notes: string | null
    clinical_findings: string | null
    updated_at: string | null
}

export interface ClinicalRecordPayload {
    record_type: ClinicalRecordType
    recorded_at?: string
    title?: string | null
    anamnesis?: string | null
    diagnosis?: string | null
    notes?: string | null
    clinical_findings?: string | null
}

export type ToothCondition =
    | 'healthy'
    | 'caries'
    | 'filling'
    | 'crown'
    | 'implant'
    | 'missing'
    | 'root_canal'
    | 'fracture'
    | 'extraction_planned'
    | 'bridge'
    | 'sealant'
    | 'unerupted'
    | 'residual_root'

export type ToothSurface =
    | 'mesial'
    | 'distal'
    | 'occlusal'
    | 'buccal'
    | 'lingual'
    | 'incisal'
    | 'cervical'

export interface ToothState {
    condition: ToothCondition
    surfaces?: ToothSurface[]
    notes?: string | null
}

export type OdontogramChart = Record<string, ToothState>

export interface OdontogramSummary {
    id: number
    schema_version: number
    recorded_at: string | null
    notes: string | null
    created_by: number | null
    creator_name: string | null
    created_at: string | null
}

export interface Odontogram extends OdontogramSummary {
    patient_id: number
    chart_data: OdontogramChart
}

export interface OdontogramPayload {
    chart_data: OdontogramChart
    recorded_at?: string
    notes?: string | null
}

export type PatientTreatmentStatus =
    | 'planned'
    | 'approved'
    | 'in_progress'
    | 'completed'
    | 'cancelled'
    | 'on_hold'

export interface PatientTreatment {
    id: number
    patient_id: number
    treatment_id: number
    catalog_code: string | null
    name: string
    description: string | null
    dentist_id: number | null
    dentist_name: string | null
    quantity: number
    duration_minutes: number
    unit_price: string
    total_price: string
    status: PatientTreatmentStatus
    planned_date: string | null
    started_at: string | null
    completed_at: string | null
    clinical_notes: string | null
    created_by: number | null
    creator_name: string | null
    created_at: string | null
    updated_at: string | null
}

export interface PatientTreatmentPayload {
    status?: PatientTreatmentStatus
    planned_date?: string | null
    description?: string | null
    clinical_notes?: string | null
}

export type ClinicalDocumentType =
    | 'radiograph'
    | 'photograph'
    | 'report'
    | 'consent'
    | 'prescription'
    | 'other'

export interface ClinicalDocument {
    id: number
    patient_id: number
    clinical_record_id: number | null
    document_type: ClinicalDocumentType
    original_name: string
    mime_type: string
    file_size: number
    description: string | null
    uploaded_by: number | null
    uploader_name: string | null
    created_at: string | null
}

export interface ClinicalDocumentPayload {
    document_type: ClinicalDocumentType
    clinical_record_id?: number | null
    description?: string | null
    file: File
}