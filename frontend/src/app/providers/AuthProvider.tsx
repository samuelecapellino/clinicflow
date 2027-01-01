import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    type PropsWithChildren,
} from 'react'

import {
    getAuthenticatedUser,
    loginUser,
    logoutUser,
    type AuthenticatedUser,
    type LoginPayload,
} from '../../features/auth/services/authService'

interface AuthContextValue {
    user: AuthenticatedUser | null
    isLoading: boolean
    login: (payload: LoginPayload) => Promise<LoginResult>
    logout: () => Promise<void>
    refreshUser: () => Promise<AuthenticatedUser | null>
}

export type LoginResult =
    | {
        twoFactorRequired: true
    }
    | {
        twoFactorRequired: false
        user: AuthenticatedUser
    }

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: PropsWithChildren) {
    const [user, setUser] = useState<AuthenticatedUser | null>(null)
    const [isLoading, setIsLoading] = useState(true)

    /**
     * Retrieve the currently authenticated user from Laravel.
     */
    const refreshUser = useCallback(async () => {
        try {
            const authenticatedUser = await getAuthenticatedUser()

            setUser(authenticatedUser)

            return authenticatedUser
        } catch {
            setUser(null)

            return null
        }
    }, [])

    /**
     * Check the existing session when the application starts.
     */
    useEffect(() => {
        let active = true

        async function initializeAuthentication() {
            await refreshUser()

            if (active) {
                setIsLoading(false)
            }
        }

        void initializeAuthentication()

        return () => {
            active = false
        }
    }, [refreshUser])

    /**
     * Authenticate the user through Laravel Fortify.
     */
    const login = useCallback(async (
        payload: LoginPayload,
    ): Promise<LoginResult> => {
        const response = await loginUser(payload)

        if (response.two_factor) {
            return {
                twoFactorRequired: true,
            }
        }

        const authenticatedUser = await refreshUser()

        if (!authenticatedUser) {
            throw new Error(
                'Login completato, ma la sessione non è stata riconosciuta.',
            )
        }

        return {
            twoFactorRequired: false,
            user: authenticatedUser,
        }
    }, [refreshUser])

    /**
     * End the authenticated Laravel session.
     */
    const logout = useCallback(async (): Promise<void> => {
        await logoutUser()

        setUser(null)
    }, [])

    return (
        <AuthContext.Provider
            value={{
                user,
                isLoading,
                login,
                logout,
                refreshUser,
            }}
        >
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth(): AuthContextValue {
    const context = useContext(AuthContext)

    if (!context) {
        throw new Error(
            'useAuth deve essere utilizzato all’interno di AuthProvider.',
        )
    }

    return context
}
