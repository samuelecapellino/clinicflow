import { Navigate, Route, Routes } from 'react-router'

import { AuthLayout } from './layouts/AuthLayout'
import { AppLayout } from './layouts/AppLayout'

import { LoginPage } from './features/auth/pages/LoginPage'
import { RegisterPage } from './features/auth/pages/RegisterPage'
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage'
import { ResetPasswordPage } from './features/auth/pages/ResetPasswordPage'
import { VerifyEmailPage } from './features/auth/pages/VerifyEmailPage'
import { MfaSetupPage } from './features/auth/pages/MfaSetupPage'

import { RequireAuth } from './features/auth/components/RequireAuth'
import { RequirePlatformRole } from './features/auth/components/RequirePlatformRole'

import { DashboardPage } from './features/dashboard/pages/DashboardPage'
import { CalendarPage } from './features/calendar/pages/CalendarPage'
import { PatientsPage } from './features/patients/pages/PatientsPage'
import { TreatmentsPage } from './features/treatments/pages/TreatmentsPage'
import { ClinicalRecordsPage } from './features/clinical-records/pages/ClinicalRecordsPage'
import { QuotesPage } from './features/quotes/pages/QuotesPage'
import { InvoicesPage } from './features/invoices/pages/InvoicesPage'
import { ModulePlaceholderPage } from './components/common/ModulePlaceholderPage'
import { PaymentsPage } from './features/payments/pages/PaymentsPage'
import { AcceptInvitationPage } from './features/auth/pages/AcceptInvitationPage'
import { StaffPage } from './features/staff/pages/StaffPage'
import { ResourcesPage } from './features/resources/pages/ResourcesPage'

function App() {
    return (
        <Routes>
            {/* Public authentication pages */}
            <Route element={<AuthLayout />}>
                <Route
                    index
                    element={<Navigate to="/login" replace />}
                />

                <Route
                    path="login"
                    element={<LoginPage />}
                />

                <Route
                    path="register"
                    element={<RegisterPage />}
                />

                <Route
                    path="accept-invitation"
                    element={<AcceptInvitationPage />}
                />

                <Route
                    path="forgot-password"
                    element={<ForgotPasswordPage />}
                />

                <Route
                    path="reset-password"
                    element={<ResetPasswordPage />}
                />

                <Route
                    path="verify-email"
                    element={<VerifyEmailPage />}
                />

                <Route
                    path="mfa-setup"
                    element={<MfaSetupPage />}
                />
            </Route>

            {/* Protected application layout */}
            <Route
                element={
                    <RequireAuth>
                        <AppLayout />
                    </RequireAuth>
                }
            >
                <Route
                    path="dashboard"
                    element={<DashboardPage />}
                />

                <Route
                    path="calendar"
                    element={<CalendarPage />}
                />

                <Route
                    path="patients"
                    element={<PatientsPage />}
                />

                <Route
                    path="clinical-records"
                    element={<ClinicalRecordsPage />}
                />

                <Route
                    path="treatments"
                    element={<TreatmentsPage />}
                />

                <Route
                    path="quotes"
                    element={<QuotesPage />}
                />

                <Route
                    path="invoices"
                    element={<InvoicesPage />}
                />

                <Route
                    path="payments"
                    element={<PaymentsPage />}
                />

                <Route
                    path="staff"
                    element={<StaffPage />}
                />

                <Route
                    path="resources"
                    element={<ResourcesPage />}
                />

                <Route
                    path="inventory"
                    element={
                        <ModulePlaceholderPage
                            title="Magazzino"
                            description="Gestione dei materiali, delle scorte e dei movimenti di magazzino."
                        />
                    }
                />

                <Route
                    path="reports"
                    element={
                        <ModulePlaceholderPage
                            title="Report"
                            description="Analisi delle attività, delle performance e dei risultati dello studio."
                        />
                    }
                />

                <Route
                    path="notifications"
                    element={
                        <ModulePlaceholderPage
                            title="Notifiche"
                            description="Avvisi, promemoria e aggiornamenti relativi alle attività dello studio."
                        />
                    }
                />

                <Route
                    path="settings"
                    element={
                        <ModulePlaceholderPage
                            title="Impostazioni"
                            description="Configurazione delle preferenze e dei dati dello studio."
                        />
                    }
                />

                <Route
                    path="subscription"
                    element={
                        <ModulePlaceholderPage
                            title="Abbonamento"
                            description="Gestione del piano ClinicFlow e delle informazioni di sottoscrizione."
                        />
                    }
                />

                <Route
                    path="profile"
                    element={
                        <ModulePlaceholderPage
                            title="Il mio profilo"
                            description="Gestione delle informazioni personali e delle preferenze dell'account."
                        />
                    }
                />

                <Route
                    path="super-admin"
                    element={
                        <RequirePlatformRole>
                            <ModulePlaceholderPage
                                title="Super Admin"
                                description="Gestione amministrativa della piattaforma ClinicFlow e dei tenant."
                            />
                        </RequirePlatformRole>
                    }
                />
            </Route>

            {/* Unknown routes */}
            <Route
                path="*"
                element={<Navigate to="/login" replace />}
            />
        </Routes>
    )
}

export default App