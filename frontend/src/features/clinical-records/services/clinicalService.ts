import api from '../../../services/api'

import type {
    ClinicalDocument,
    ClinicalDocumentPayload,
    ClinicalPagination,
    ClinicalRecord,
    ClinicalRecordPayload,
    ClinicalRecordSummary,
    Odontogram,
    OdontogramPayload,
    OdontogramSummary,
    PatientTreatment,
    PatientTreatmentPayload,
} from '../types/clinical'

interface ClinicalRecordsResponse {
    records: ClinicalPagination<ClinicalRecordSummary>
}

interface ClinicalRecordResponse {
    record: ClinicalRecord
}

interface OdontogramsResponse {
    odontograms: ClinicalPagination<OdontogramSummary>
}

interface OdontogramResponse {
    odontogram: Odontogram
}

interface PatientTreatmentsResponse {
    treatments: ClinicalPagination<PatientTreatment>
}

interface PatientTreatmentResponse {
    treatment: PatientTreatment
}

interface ClinicalDocumentsResponse {
    documents: ClinicalPagination<ClinicalDocument>
}

interface ClinicalDocumentResponse {
    document: ClinicalDocument
}

const patientPath = (patientId: number) =>
    `/api/patients/${patientId}`

export async function getClinicalRecords(
    patientId: number,
): Promise<ClinicalPagination<ClinicalRecordSummary>> {
    const response = await api.get<ClinicalRecordsResponse>(
        `${patientPath(patientId)}/clinical-records`,
    )

    return response.data.records
}

export async function getClinicalRecord(
    patientId: number,
    recordId: number,
): Promise<ClinicalRecord> {
    const response = await api.get<ClinicalRecordResponse>(
        `${patientPath(patientId)}/clinical-records/${recordId}`,
    )

    return response.data.record
}

export async function createClinicalRecord(
    patientId: number,
    payload: ClinicalRecordPayload,
): Promise<ClinicalRecord> {
    const response = await api.post<ClinicalRecordResponse>(
        `${patientPath(patientId)}/clinical-records`,
        payload,
    )

    return response.data.record
}

export async function updateClinicalRecord(
    patientId: number,
    recordId: number,
    payload: Partial<ClinicalRecordPayload>,
): Promise<ClinicalRecord> {
    const response = await api.put<ClinicalRecordResponse>(
        `${patientPath(patientId)}/clinical-records/${recordId}`,
        payload,
    )

    return response.data.record
}

export async function getOdontograms(
    patientId: number,
): Promise<ClinicalPagination<OdontogramSummary>> {
    const response = await api.get<OdontogramsResponse>(
        `${patientPath(patientId)}/odontograms`,
    )

    return response.data.odontograms
}

export async function getOdontogram(
    patientId: number,
    odontogramId: number,
): Promise<Odontogram> {
    const response = await api.get<OdontogramResponse>(
        `${patientPath(patientId)}/odontograms/${odontogramId}`,
    )

    return response.data.odontogram
}

export async function createOdontogram(
    patientId: number,
    payload: OdontogramPayload,
): Promise<Odontogram> {
    const response = await api.post<OdontogramResponse>(
        `${patientPath(patientId)}/odontograms`,
        payload,
    )

    return response.data.odontogram
}

export async function getPatientTreatments(
    patientId: number,
): Promise<ClinicalPagination<PatientTreatment>> {
    const response = await api.get<PatientTreatmentsResponse>(
        `${patientPath(patientId)}/treatments`,
    )

    return response.data.treatments
}

export async function updatePatientTreatment(
    patientId: number,
    treatmentId: number,
    payload: PatientTreatmentPayload,
): Promise<PatientTreatment> {
    const response = await api.put<PatientTreatmentResponse>(
        `${patientPath(patientId)}/treatments/${treatmentId}`,
        payload,
    )

    return response.data.treatment
}

export async function getClinicalDocuments(
    patientId: number,
): Promise<ClinicalPagination<ClinicalDocument>> {
    const response = await api.get<ClinicalDocumentsResponse>(
        `${patientPath(patientId)}/clinical-documents`,
    )

    return response.data.documents
}

export async function uploadClinicalDocument(
    patientId: number,
    payload: ClinicalDocumentPayload,
): Promise<ClinicalDocument> {
    const formData = new FormData()

    formData.append('document_type', payload.document_type)
    formData.append('file', payload.file)

    if (payload.clinical_record_id) {
        formData.append(
            'clinical_record_id',
            String(payload.clinical_record_id),
        )
    }

    if (payload.description) {
        formData.append('description', payload.description)
    }

    const response = await api.post<ClinicalDocumentResponse>(
        `${patientPath(patientId)}/clinical-documents`,
        formData,
    )

    return response.data.document
}

export async function downloadClinicalDocument(
    patientId: number,
    documentId: number,
): Promise<Blob> {
    const response = await api.get(
        `${patientPath(patientId)}/clinical-documents/${documentId}/download`,
        {
            responseType: 'blob',
        },
    )

    return response.data as Blob
}