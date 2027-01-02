<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Services\AppointmentService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AppointmentController extends Controller
{
    /**
     * Create a new appointment.
     */
    public function store(
        Request $request,
        AppointmentService $appointmentService,
        NotificationService $notificationService
    ): JsonResponse {
        $data = $request->validate([
            'patient_id' => [
                'required',
                'integer',
                'min:1',
            ],

            'dentist_id' => [
                'required',
                'integer',
                'min:1',
            ],

            'room_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
            ],

            'start_at' => [
                'required',
                'date_format:Y-m-d H:i:s',
            ],

            'end_at' => [
                'required',
                'date_format:Y-m-d H:i:s',
            ],

            'title' => [
                'sometimes',
                'nullable',
                'string',
                'max:150',
            ],

            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:5000',
            ],

            'treatments' => [
                'sometimes',
                'array',
                'max:10',
            ],

            'treatments.*.treatment_id' => [
                'required',
                'integer',
                'min:1',
                'distinct',
            ],

            'treatments.*.quantity' => [
                'sometimes',
                'required',
                'integer',
                'between:1,10',
            ],

            'treatments.*.notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:1000',
            ],

            'equipment_ids' => [
                'sometimes',
                'array',
                'max:10',
            ],

            'equipment_ids.*' => [
                'required',
                'integer',
                'min:1',
                'distinct',
            ],
        ]);

        $membership = $this->activeMembership($request);

        $appointment = $appointmentService->create(
            $membership,
            $request->user(),
            $data
        );

        $notificationService->notifyByPermissionSafely(
            (int) $membership->tenant_id,
            'calendar.view',
            [
                'type' => 'appointment',
                'title' => 'Nuovo appuntamento in calendario',
                'message' => 'È stato inserito un nuovo appuntamento.',
                'data' => [
                    'appointment_id' => (int) $appointment['id'],
                    'status' => $appointment['status'],
                    'start_at' => $appointment['start_at'],
                ],
            ],
            'appointment:'.$appointment['id'].':created',
            (int) $request->user()->id
        );

        return response()->json([
            'message' => 'Appuntamento creato correttamente.',
            'appointment' => $appointment,
        ], 201);
    }

    /**
     * Reschedule or update an existing appointment.
     *
     * Patient, dentist and room assignments are immutable in this operation.
     */
    public function update(
        Request $request,
        int $appointment,
        AppointmentService $appointmentService
    ): JsonResponse {
        $data = $request->validate([
            'start_at' => [
                'required',
                'date_format:Y-m-d H:i:s',
            ],

            'end_at' => [
                'required',
                'date_format:Y-m-d H:i:s',
            ],

            'title' => [
                'sometimes',
                'nullable',
                'string',
                'max:150',
            ],

            'notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:5000',
            ],

            'treatments' => [
                'sometimes',
                'array',
                'max:10',
            ],

            'treatments.*.treatment_id' => [
                'required',
                'integer',
                'min:1',
                'distinct',
            ],

            'treatments.*.quantity' => [
                'sometimes',
                'required',
                'integer',
                'between:1,10',
            ],

            'treatments.*.notes' => [
                'sometimes',
                'nullable',
                'string',
                'max:1000',
            ],
            'equipment_ids' => [
                'sometimes',
                'array',
                'max:10',
            ],

            'equipment_ids.*' => [
                'required',
                'integer',
                'min:1',
                'distinct',
            ],
        ]);

        $membership = $this->activeMembership($request);

        $updatedAppointment = $appointmentService->update(
            $membership,
            $appointment,
            $data
        );

        return response()->json([
            'message' => 'Appuntamento aggiornato correttamente.',
            'appointment' => $updatedAppointment,
        ]);
    }

    /**
     * Update the operational status of an appointment.
     */
    public function updateStatus(
        Request $request,
        int $appointment,
        AppointmentService $appointmentService,
        NotificationService $notificationService
    ): JsonResponse {
        $data = $request->validate([
            'status' => [
                'required',
                'string',
                Rule::in([
                    'confirmed',
                    'checked_in',
                    'in_progress',
                    'completed',
                    'no_show',
                ]),
            ],
        ]);

        $membership = $this->activeMembership($request);

        $updatedAppointment = $appointmentService->updateStatus(
            $membership,
            $appointment,
            $data['status']
        );

        if ($data['status'] === 'confirmed') {
            $notificationService->notifyByPermissionSafely(
                (int) $membership->tenant_id,
                'calendar.view',
                [
                    'type' => 'appointment',
                    'title' => 'Appuntamento confermato',
                    'message' => 'Un appuntamento è stato confermato.',
                    'data' => [
                        'appointment_id' => (int) $updatedAppointment['id'],
                        'status' => $updatedAppointment['status'],
                        'start_at' => $updatedAppointment['start_at'],
                    ],
                ],
                'appointment:'.$updatedAppointment['id'].':confirmed',
                (int) $request->user()->id
            );
        }

        return response()->json([
            'message' => 'Stato dell’appuntamento aggiornato.',
            'appointment' => $updatedAppointment,
        ]);
    }

    /**
     * Cancel an appointment while preserving its historical record.
     */
    public function destroy(
        Request $request,
        int $appointment,
        AppointmentService $appointmentService,
        NotificationService $notificationService
    ): JsonResponse {
        $data = $request->validate([
            'cancellation_reason' => [
                'sometimes',
                'nullable',
                'string',
                'max:255',
            ],
        ]);

        $membership = $this->activeMembership($request);

        $cancelledAppointment = $appointmentService->cancel(
            $membership,
            $appointment,
            $data['cancellation_reason'] ?? null
        );

        $notificationService->notifyByPermissionSafely(
            (int) $membership->tenant_id,
            'calendar.view',
            [
                'type' => 'appointment',
                'title' => 'Appuntamento cancellato',
                'message' => 'Un appuntamento presente in calendario è stato cancellato.',
                'data' => [
                    'appointment_id' => (int) $cancelledAppointment['id'],
                    'status' => $cancelledAppointment['status'],
                ],
            ],
            'appointment:'.$cancelledAppointment['id'].':cancelled',
            (int) $request->user()->id
        );

        return response()->json([
            'message' => 'Appuntamento cancellato.',
            'appointment' => $cancelledAppointment,
        ]);
    }

    /**
     * Retrieve the tenant membership resolved by EnsureTenantPermission.
     */
    private function activeMembership(Request $request): TenantUser
    {
        $membership = $request->attributes->get(
            'active_tenant_membership'
        );

        if (! $membership instanceof TenantUser) {
            abort(
                500,
                'Il contesto dello studio non è stato inizializzato.'
            );
        }

        return $membership;
    }
}
