
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'

import { Button, Card, Badge } from '../../../components/ui'

interface AuthPlaceholderPageProps {
    title: string
    description: string
}

export function AuthPlaceholderPage({
    title,
    description,
}: AuthPlaceholderPageProps) {
    return (
        <Card className="w-full p-7 sm:p-9">

            <Badge variant="primary" className="mb-5 w-fit">
                Authentication
            </Badge>

            <h2 className="text-2xl font-bold tracking-tight">
                {title}
            </h2>

            <p className="mt-3 text-sm leading-7 text-content-muted">
                {description}
            </p>

            <p className="mt-5 rounded-control border border-white/10 bg-white/[0.03] p-4 text-xs leading-6 text-content-muted">
                Questa schermata verrà completata durante lo sviluppo del
                modulo di autenticazione e della relativa integrazione
                con Laravel.
            </p>

            <Link to="/login" className="mt-7 inline-flex">
                <Button variant="secondary">
                    <ArrowLeft size={16} />
                    Torna al login
                </Button>
            </Link>

        </Card>
    )
}
