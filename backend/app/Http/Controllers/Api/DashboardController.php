<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\DashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DashboardController extends Controller
{
    /**
     * Return the dashboard data for the authenticated user.
     */
    public function __invoke(
        Request $request,
        DashboardService $dashboardService
    ): JsonResponse {
        $filters = $request->validate([
            'period' => [
                'sometimes',
                'required',
                'string',
                Rule::in(['7d', '30d', '90d', '12m']),
            ],

            'dentist_id' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1',
            ],
        ]);

        return response()->json(
            $dashboardService->build(
                $request->user(),
                $filters
            )
        );
    }
}
