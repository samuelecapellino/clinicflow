
export interface ClinicalDirectoryDentist {
    id: number
    name: string | null
}

export interface ClinicalDirectoryPatient {
    id: number
    patient_number: string
    first_name: string
    last_name: string
    reference_dentist: ClinicalDirectoryDentist | null
    clinical_records_count: number
    odontograms_count: number
    clinical_documents_count: number
    patient_treatments_count: number
}

export interface ClinicalDirectoryPagination {
    data: ClinicalDirectoryPatient[]
    current_page: number
    last_page: number
    per_page: number
    total: number
}

export interface ClinicalDirectoryResponse {
    patients: ClinicalDirectoryPagination
}

export interface ClinicalDirectoryFilters {
    search?: string
    per_page?: number
    page?: number
}
