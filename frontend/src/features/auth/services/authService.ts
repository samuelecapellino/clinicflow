import api, { initializeCsrfCookie } from '../../../services/api'

export interface RegisterPayload {
    clinicName: string
    ownerName: string
    email: string
    password: string
    password_confirmation: string
    termsAccepted: boolean
}

export interface LoginPayload {
    email: string
    password: string
    remember: boolean
}


export interface AuthenticatedUser {
    id: number
    name: string
    email: string
    email_verified_at: string | null
    platform_roles: string[]
}


export interface LoginResponse {
    two_factor?: boolean
}

export async function registerUser(
    payload: RegisterPayload,
): Promise<void> {
    await initializeCsrfCookie()

    await api.post('/register', payload)
}

export async function loginUser(
    payload: LoginPayload,
): Promise<LoginResponse> {
    await initializeCsrfCookie()

    const response = await api.post<LoginResponse>('/login', payload)

    return response.data ?? {}
}

export async function logoutUser(): Promise<void> {
    await initializeCsrfCookie()

    await api.post('/logout')
}

export async function getAuthenticatedUser(): Promise<AuthenticatedUser> {
    const response = await api.get<AuthenticatedUser>('/api/user')

    return response.data
}

export async function resendVerificationEmail(): Promise<void> {
    await initializeCsrfCookie()

    await api.post('/email/verification-notification')
}
