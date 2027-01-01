import api from '../../../services/api'

import type {
    Room,
    RoomPayload,
    Equipment,
    EquipmentPayload,
    EquipmentStatus,
    EquipmentMaintenance,
    EquipmentMaintenancePayload,
    EquipmentMaintenanceUpdatePayload,
    EquipmentMaintenanceStatus,
    PaginatedResourceResponse,
    ResourceDirectoryFilters,
    ResourceMutationResponse,
} from '../types/resources'

// ============================================
// ROOMS
// ============================================

export async function getRooms(
    filters: ResourceDirectoryFilters = {},
): Promise<PaginatedResourceResponse<Room>> {
    const response = await api.get<PaginatedResourceResponse<Room>>(
        '/api/rooms',
        { params: filters },
    )

    return response.data
}

export async function getRoom(
    roomId: number,
): Promise<{ room: Room }> {
    const response = await api.get<{ room: Room }>(
        `/api/rooms/${roomId}`,
    )

    return response.data
}

export async function createRoom(
    payload: RoomPayload,
): Promise<ResourceMutationResponse<Room>> {
    const response = await api.post<ResourceMutationResponse<Room>>(
        '/api/rooms',
        payload,
    )

    return response.data
}

export async function updateRoom(
    roomId: number,
    payload: RoomPayload,
): Promise<ResourceMutationResponse<Room>> {
    const response = await api.put<ResourceMutationResponse<Room>>(
        `/api/rooms/${roomId}`,
        payload,
    )

    return response.data
}

export async function updateRoomStatus(
    roomId: number,
    isActive: boolean,
): Promise<ResourceMutationResponse<Room>> {
    const response = await api.patch<ResourceMutationResponse<Room>>(
        `/api/rooms/${roomId}/status`,
        { is_active: isActive },
    )

    return response.data
}

// ============================================
// EQUIPMENT
// ============================================

export async function getEquipments(
    filters: ResourceDirectoryFilters = {},
): Promise<PaginatedResourceResponse<Equipment>> {
    const response = await api.get<PaginatedResourceResponse<Equipment>>(
        '/api/equipments',
        { params: filters },
    )

    return response.data
}

export async function getEquipment(
    equipmentId: number,
): Promise<{ equipment: Equipment }> {
    const response = await api.get<{ equipment: Equipment }>(
        `/api/equipments/${equipmentId}`,
    )

    return response.data
}

export async function createEquipment(
    payload: EquipmentPayload,
): Promise<ResourceMutationResponse<Equipment>> {
    const response = await api.post<ResourceMutationResponse<Equipment>>(
        '/api/equipments',
        payload,
    )

    return response.data
}

export async function updateEquipment(
    equipmentId: number,
    payload: EquipmentPayload,
): Promise<ResourceMutationResponse<Equipment>> {
    const response = await api.put<ResourceMutationResponse<Equipment>>(
        `/api/equipments/${equipmentId}`,
        payload,
    )

    return response.data
}

export async function updateEquipmentStatus(
    equipmentId: number,
    status: EquipmentStatus,
): Promise<ResourceMutationResponse<Equipment>> {
    const response = await api.patch<ResourceMutationResponse<Equipment>>(
        `/api/equipments/${equipmentId}/status`,
        { status },
    )

    return response.data
}

// ============================================
// EQUIPMENT MAINTENANCE
// ============================================

export async function getEquipmentMaintenances(
    filters: ResourceDirectoryFilters = {},
): Promise<PaginatedResourceResponse<EquipmentMaintenance>> {
    const response = await api.get<
        PaginatedResourceResponse<EquipmentMaintenance>
    >(
        '/api/equipment-maintenances',
        { params: filters },
    )

    return response.data
}

export async function getEquipmentMaintenance(
    maintenanceId: number,
): Promise<{ maintenance: EquipmentMaintenance }> {
    const response = await api.get<{ maintenance: EquipmentMaintenance }>(
        `/api/equipment-maintenances/${maintenanceId}`,
    )

    return response.data
}

export async function createEquipmentMaintenance(
    payload: EquipmentMaintenancePayload,
): Promise<ResourceMutationResponse<EquipmentMaintenance>> {
    const response = await api.post<
        ResourceMutationResponse<EquipmentMaintenance>
    >(
        '/api/equipment-maintenances',
        payload,
    )

    return response.data
}

export async function updateEquipmentMaintenance(
    maintenanceId: number,
    payload: EquipmentMaintenanceUpdatePayload,
): Promise<ResourceMutationResponse<EquipmentMaintenance>> {
    const response = await api.put<
        ResourceMutationResponse<EquipmentMaintenance>
    >(
        `/api/equipment-maintenances/${maintenanceId}`,
        payload,
    )

    return response.data
}

export async function updateEquipmentMaintenanceStatus(
    maintenanceId: number,
    status: EquipmentMaintenanceStatus,
): Promise<ResourceMutationResponse<EquipmentMaintenance>> {
    const response = await api.patch<
        ResourceMutationResponse<EquipmentMaintenance>
    >(
        `/api/equipment-maintenances/${maintenanceId}/status`,
        { status },
    )

    return response.data
}