
import api from '../../../services/api'

import type {
    ClinicalDirectoryFilters,
    ClinicalDirectoryResponse,
} from '../types/clinicalDirectory'

export async function getClinicalDirectory(
    filters: ClinicalDirectoryFilters = {},
): Promise<ClinicalDirectoryResponse> {
    const response = await api.get<ClinicalDirectoryResponse>(
        '/api/clinical-records',
        { params: filters },
    )

    return response.data
}
