<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\StaffInvitationMail;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Models\User;
use App\Services\NotificationService;
use App\Services\StaffService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Throwable;

class StaffController extends Controller
{
    /**
     * Return the staff directory.
     */
    public function index(
        Request $request,
        StaffService $staffService
    ): JsonResponse {
        $filters = $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'status' => [
                'sometimes',
                'nullable',
                Rule::in(['active', 'suspended']),
            ],
            'role' => [
                'sometimes',
                'nullable',
                Rule::in([
                    'admin',
                    'dentist',
                    'hygienist',
                    'assistant',
                    'receptionist',
                    'accountant',
                ]),
            ],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ]);

        return response()->json(
            $staffService->paginateStaff(
                $this->membership($request),
                $filters
            )
        );
    }

    /**
     * Return assignable tenant roles.
     */
    public function roles(): JsonResponse
    {
        $roles = Role::query()
            ->where('scope', 'tenant')
            ->whereIn('slug', [
                'admin',
                'dentist',
                'hygienist',
                'assistant',
                'receptionist',
                'accountant',
            ])
            ->orderBy('name')
            ->get([
                'id',
                'name',
                'slug',
                'description',
            ]);

        return response()->json([
            'roles' => $roles,
        ]);
    }

    /**
     * Return one staff member.
     */
    public function show(
        Request $request,
        int $staff,
        StaffService $staffService
    ): JsonResponse {
        return response()->json([
            'staff' => $staffService->findStaff(
                $this->membership($request),
                $staff
            ),
        ]);
    }

    /**
     * Update a staff profile.
     */
    public function update(
        Request $request,
        int $staff,
        StaffService $staffService
    ): JsonResponse {
        $data = $request->validate([
            'first_name' => [
                'sometimes',
                'required',
                'string',
                'max:100',
            ],
            'last_name' => [
                'sometimes',
                'required',
                'string',
                'max:100',
            ],
            'phone' => [
                'sometimes',
                'nullable',
                'string',
                'max:40',
            ],
            'role_id' => [
                'sometimes',
                'integer',
                'min:1',
            ],
            'professional_license_number' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
            'specialization' => [
                'sometimes',
                'nullable',
                'string',
                'max:150',
            ],
            'biography' => [
                'sometimes',
                'nullable',
                'string',
                'max:5000',
            ],
            'calendar_color' => [
                'sometimes',
                'nullable',
                'regex:/^#[0-9A-Fa-f]{6}$/',
            ],
        ]);

        return response()->json([
            'message' => 'Profilo del collaboratore aggiornato.',
            'staff' => $staffService->updateStaff(
                $this->membership($request),
                $staff,
                $data
            ),
        ]);
    }

    /**
     * Suspend or reactivate a staff account.
     */
    public function updateStatus(
        Request $request,
        int $staff,
        StaffService $staffService
    ): JsonResponse {
        $data = $request->validate([
            'status' => [
                'required',
                Rule::in(['active', 'suspended']),
            ],
        ]);

        return response()->json([
            'message' => $data['status'] === 'active'
                ? 'Collaboratore riattivato.'
                : 'Collaboratore sospeso.',
            'staff' => $staffService->updateStaffStatus(
                $this->membership($request),
                $staff,
                $data['status']
            ),
        ]);
    }

    /**
     * Return invitations for the active tenant.
     */
    public function invitations(
        Request $request,
        StaffService $staffService
    ): JsonResponse {
        $filters = $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'status' => [
                'sometimes',
                'nullable',
                Rule::in([
                    'pending',
                    'expired',
                    'accepted',
                    'revoked',
                ]),
            ],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ]);

        return response()->json(
            $staffService->paginateInvitations(
                $this->membership($request),
                $filters
            )
        );
    }

    /**
     * Create an invitation and send it to the invited email address.
     *
     * The plain token is never stored in notifications or logs.
     */
    public function storeInvitation(
        Request $request,
        StaffService $staffService,
        NotificationService $notificationService
    ): JsonResponse {
        $data = $request->validate([
            'first_name' => [
                'required',
                'string',
                'max:100',
            ],
            'last_name' => [
                'required',
                'string',
                'max:100',
            ],
            'email' => [
                'required',
                'email',
                'max:255',
            ],
            'phone' => [
                'sometimes',
                'nullable',
                'string',
                'max:40',
            ],
            'role_id' => [
                'required',
                'integer',
                'min:1',
            ],
            'professional_license_number' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],
            'specialization' => [
                'sometimes',
                'nullable',
                'string',
                'max:150',
            ],
            'biography' => [
                'sometimes',
                'nullable',
                'string',
                'max:5000',
            ],
            'calendar_color' => [
                'sometimes',
                'nullable',
                'regex:/^#[0-9A-Fa-f]{6}$/',
            ],
        ]);

        $membership = $this->membership($request);

        $result = $staffService->createInvitation(
            $membership,
            $request->user(),
            $data
        );

        $invitation = $result['invitation'];

        $tenant = Tenant::query()
            ->whereKey($membership->tenant_id)
            ->firstOrFail();

        $frontendUrl = rtrim(
            (string) config('app.frontend_url'),
            '/'
        );

        $acceptanceUrl = $frontendUrl
            .'/accept-invitation?token='
            .rawurlencode($result['token']);

        try {
            Mail::to($invitation['email'])->send(
                new StaffInvitationMail(
                    firstName: $invitation['first_name'],
                    studioName: $tenant->name,
                    roleName: $invitation['role']['name'] ?? 'Collaboratore',
                    acceptanceUrl: $acceptanceUrl,
                    expiresAt: Carbon::parse(
                        $invitation['expires_at']
                    )->format('d/m/Y H:i')
                )
            );
        } catch (Throwable $exception) {
            report($exception);

            // Invalidate the invitation if email delivery fails.
            try {
                $staffService->revokeInvitation(
                    $membership,
                    (int) $invitation['id']
                );
            } catch (Throwable $revokeException) {
                report($revokeException);
            }

            return response()->json([
                'message' => 'Non è stato possibile inviare l’email. L’invito è stato invalidato: puoi crearne uno nuovo.',
            ], 503);
        }

        // Notify authorized studio members only after successful email delivery.
        $notificationService->notifyByPermissionSafely(
            (int) $membership->tenant_id,
            'staff.view',
            [
                'type' => 'staff',
                'title' => 'Nuovo invito al personale',
                'message' => 'È stato inviato un invito per un nuovo collaboratore.',
                'data' => [
                    'invitation_id' => (int) $invitation['id'],
                ],
            ],
            'staff-invitation:'.$invitation['id'].':created',
            (int) $request->user()->id
        );

        return response()->json([
            'message' => 'Invito creato e inviato correttamente.',
            'invitation' => $invitation,
        ], 201);
    }

    /**
     * Revoke an invitation.
     */
    public function revokeInvitation(
        Request $request,
        int $invitation,
        StaffService $staffService,
        NotificationService $notificationService
    ): JsonResponse {
        $membership = $this->membership($request);

        $revokedInvitation = $staffService->revokeInvitation(
            $membership,
            $invitation
        );

        $notificationService->notifyByPermissionSafely(
            (int) $membership->tenant_id,
            'staff.view',
            [
                'type' => 'staff',
                'title' => 'Invito al personale revocato',
                'message' => 'Un invito per un nuovo collaboratore è stato revocato.',
                'data' => [
                    'invitation_id' => $invitation,
                ],
            ],
            'staff-invitation:'.$invitation.':revoked',
            (int) $request->user()->id
        );

        return response()->json([
            'message' => 'Invito revocato.',
            'invitation' => $revokedInvitation,
        ]);
    }

    /**
     * Accept an invitation for a new account.
     *
     * This endpoint is public and protected by rate limiting.
     */
    public function accept(
        Request $request,
        StaffService $staffService,
        NotificationService $notificationService
    ): JsonResponse {
        $data = $request->validate([
            'token' => [
                'required',
                'string',
                'min:32',
                'max:128',
            ],
            'password' => [
                'required',
                'string',
                'confirmed',
                Password::defaults(),
            ],
        ]);

        $user = $staffService->acceptInvitation(
            $data['token'],
            null,
            $data['password']
        );

        // The membership has already been created successfully.
        $this->notifyMembershipAccepted(
            $user,
            $notificationService
        );

        return response()->json([
            'message' => 'Invito accettato. Ora puoi accedere a ClinicFlow.',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
        ], 201);
    }

    /**
     * Accept an invitation using an existing authenticated account.
     */
    public function acceptForAuthenticatedUser(
        Request $request,
        StaffService $staffService,
        NotificationService $notificationService
    ): JsonResponse {
        $data = $request->validate([
            'token' => [
                'required',
                'string',
                'min:32',
                'max:128',
            ],
        ]);

        $user = $staffService->acceptInvitation(
            $data['token'],
            $request->user()
        );

        // The membership has already been created successfully.
        $this->notifyMembershipAccepted(
            $user,
            $notificationService
        );

        return response()->json([
            'message' => 'Invito accettato. Ora fai parte dello studio.',
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
        ]);
    }

    /**
     * Notify authorized studio members when an invitation is accepted.
     *
     * The new collaborator does not receive a notification about
     * their own acceptance.
     */
    private function notifyMembershipAccepted(
        User $user,
        NotificationService $notificationService
    ): void {
        try {
            $membership = TenantUser::query()
                ->where('user_id', $user->id)
                ->where('status', 'active')
                ->first();

            if ($membership === null) {
                return;
            }

            $notificationService->notifyByPermissionSafely(
                (int) $membership->tenant_id,
                'staff.view',
                [
                    'type' => 'staff',
                    'title' => 'Nuovo collaboratore nello studio',
                    'message' => 'Un invito è stato accettato e un nuovo collaboratore è entrato nello studio.',
                    'data' => [
                        'membership_id' => (int) $membership->id,
                    ],
                ],
                'staff-membership:'.$membership->id.':accepted',
                (int) $user->id
            );
        } catch (Throwable $exception) {
            // Notification failures must never undo a successful acceptance.
            report($exception);
        }
    }

    /**
     * Retrieve the active tenant membership placed on the request
     * by EnsureTenantPermission.
     */
    private function membership(Request $request): TenantUser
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
