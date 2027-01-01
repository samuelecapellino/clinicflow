import api from '../../../services/api'

import type {
    DashboardFilters,
    DashboardResponse,
} from '../types/dashboard'

export async function getDashboard(
    filters: DashboardFilters = {
        period: '30d',
    },
): Promise<DashboardResponse> {
    const response = await api.get<DashboardResponse>(
        '/api/dashboard',
        {
            params: {
                period: filters.period,
                dentist_id: filters.dentist_id ?? undefined,
            },
        },
    )

    return response.data
}
