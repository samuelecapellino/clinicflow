export type RoomStatus = 'active' | 'inactive'

export interface Room {
    id: number
    tenant_id: number
    name: string
    code: string
    type: string | null
    floor: string | null
    description: string | null
    capacity: number
    is_active: boolean
    appointments_count?: number
    active_appointments_count?: number
    created_at?: string
    updated_at?: string
}

export interface RoomPayload {
    name: string
    code: string
    type: string | null
    floor: string | null
    description: string | null
    capacity: number
}

export type EquipmentStatus =
    | 'operational'
    | 'maintenance'
    | 'out_of_service'
    | 'retired'

export interface EquipmentRoom {
    id: number
    name: string
    code: string
}

export interface Equipment {
    id: number
    tenant_id: number
    room_id: number | null
    code: string
    name: string
    category: string
    brand: string | null
    model: string | null
    serial_number: string | null
    description: string | null
    purchase_date: string | null
    warranty_until: string | null
    status: EquipmentStatus
    room: EquipmentRoom | null
    appointments_count?: number
    upcoming_appointments_count?: number
    active_maintenances_count?: number
    created_at?: string
    updated_at?: string
}

export interface EquipmentPayload {
    code: string
    name: string
    category: string
    room_id: number | null
    brand: string | null
    model: string | null
    serial_number: string | null
    description: string | null
    purchase_date: string | null
    warranty_until: string | null
}

export type EquipmentMaintenanceType =
    | 'preventive'
    | 'breakdown'
    | 'repair'
    | 'inspection'

export type EquipmentMaintenanceStatus =
    | 'reported'
    | 'scheduled'
    | 'in_progress'
    | 'completed'
    | 'cancelled'

export interface MaintenanceEquipment {
    id: number
    tenant_id: number
    room_id: number | null
    code: string
    name: string
    status?: EquipmentStatus
    room?: {
        id: number
        name: string
    } | null
}

export interface MaintenanceCreator {
    id: number
    name: string
}

export interface EquipmentMaintenance {
    id: number
    tenant_id: number
    equipment_id: number
    type: EquipmentMaintenanceType
    status: EquipmentMaintenanceStatus
    title: string
    description: string | null
    start_at: string
    end_at: string | null
    reported_at: string | null
    completed_at: string | null
    technician_name: string | null
    vendor_name: string | null
    work_performed: string | null
    cost: number | string | null
    created_by: number | null
    equipment: MaintenanceEquipment
    creator: MaintenanceCreator | null
    created_at: string
    updated_at: string
}

export interface EquipmentMaintenancePayload {
    equipment_id: number
    type: EquipmentMaintenanceType
    title: string
    description: string | null
    start_at: string
    end_at: string | null
    technician_name: string | null
    vendor_name: string | null
    cost: number | null
}

export interface EquipmentMaintenanceUpdatePayload {
    title: string
    description: string | null
    start_at: string
    end_at: string | null
    technician_name: string | null
    vendor_name: string | null
    cost: number | null
}

export interface PaginatedResourceResponse<T> {
    current_page: number
    data: T[]
    first_page_url?: string | null
    from: number | null
    last_page: number
    last_page_url?: string | null
    next_page_url?: string | null
    path?: string
    per_page: number
    prev_page_url?: string | null
    to: number | null
    total: number
}

export interface ResourceMutationResponse<T> {
    message: string
    room?: T
    equipment?: T
    maintenance?: T
}

export interface ResourceDirectoryFilters {
    search?: string
    status?: string
    category?: string
    room_id?: number | null
    equipment_id?: number
    type?: string
    per_page?: number
    page?: number
}